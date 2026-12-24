import type { BrowserContext, Page, Route, WebSocketRoute } from '@playwright/test';
import { TestServer } from '../tests/server';

type Body = Record<string, string>;
const FUNCTIONS: Record<string, string[]> = {
  create_household: ['list_name', 'my_name'],
  create_invite: ['household'],
  join_household: ['code', 'my_name'],
  remove_member: ['household', 'member'],
  leave_household: ['household'],
};

/**
 * Answers in place of Supabase, with the project's own tables and rules in a
 * real Postgres. No browser test ever reaches the real server.
 */
export class FakeCloud {
  private sockets = new Map<WebSocketRoute, string>();
  private offline = new Set<BrowserContext>();
  readonly server: TestServer;
  constructor(server: TestServer) {
    this.server = server;
  }

  static start = async () => new FakeCloud(await TestServer.start());

  /** Connects a phone to this server. */
  async connect(context: BrowserContext): Promise<void> {
    await context.route('https://sharing.test/**', (route) =>
      this.offline.has(context) ? route.abort('internetdisconnected') : this.answer(route),
    );
    await context.routeWebSocket(/sharing\.test/, (socket) => {
      socket.onMessage((message) => {
        const [join, ref, topic, event] = JSON.parse(String(message)) as [string, string, string, string];
        const response = event === 'phx_join'
          ? { postgres_changes: [{ id: 1, event: '*', schema: 'public', table: 'entries', filter: `household_id=eq.${topic.split(':').at(-1)}` }] }
          : {};
        if (event === 'phx_join') this.sockets.set(socket, topic);
        socket.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response }]));
      });
      socket.onClose(() => void this.sockets.delete(socket));
    });
  }

  /** The page still loads, as it does from an installed app, but the server is out of reach. */
  cutOff(page: Page): void {
    this.offline.add(page.context());
  }

  async setOffline(page: Page, offline: boolean): Promise<void> {
    if (offline) this.offline.add(page.context());
    else this.offline.delete(page.context());
    await page.context().setOffline(offline);
  }

  private tell(household: string) {
    for (const [socket, topic] of this.sockets) {
      if (!topic.endsWith(household)) continue;
      const data = { type: 'INSERT', schema: 'public', table: 'entries', commit_timestamp: new Date().toISOString(), columns: [], record: {}, errors: null };
      socket.send(JSON.stringify([null, null, topic, 'postgres_changes', { ids: [1], data }]));
    }
  }

  private async answer(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const send = (status: number, json?: unknown) => route.fulfill(json === undefined ? { status, headers } : { status, headers, json });
    if (request.method() === 'OPTIONS') return send(204);
    const token = request.headers().authorization?.split('.')[1] ?? '';
    const user = token ? (JSON.parse(Buffer.from(token, 'base64url').toString()) as { sub: string }).sub : null;
    const body = request.postData() ? (request.postDataJSON() as Body) : {};
    try {
      if (url.pathname.startsWith('/auth/')) return await this.account(url, body, send);
      const what = url.pathname.replace('/rest/v1/', '');
      if (what.startsWith('rpc/')) {
        const name = what.slice(4);
        return await send(200, await this.server.call(user, name, ...FUNCTIONS[name]!.map((a) => body[a])));
      }
      if (what === 'entries' && request.method() === 'POST') {
        const rows = request.postDataJSON() as { household_id: string; kind: string; key: string; updated_at: number; data: Record<string, unknown> }[];
        const household = rows[0]!.household_id;
        await this.server.push(user, household, rows.map((r) => ({ kind: r.kind, key: r.key, updatedAt: r.updated_at, data: r.data })));
        await send(201);
        return this.tell(household);
      }
      if (what === 'entries') {
        const after = Number(url.searchParams.get('seq')!.slice(3));
        const rows = await this.server.remote(user!, url.searchParams.get('household_id')!.slice(3)).pull(after);
        return await send(200, rows.map((r) => ({ kind: r.kind, key: r.key, updated_at: r.updatedAt, data: r.data, seq: r.seq })));
      }
      return await send(200, await this.server.as(user, what === 'households'
        ? 'select id, name from public.households order by created_at'
        : 'select household_id, user_id, name, role from public.household_members order by joined_at'));
    } catch (e) {
      const { message, code } = e as { message: string; code?: string };
      await send(code === '42501' ? 403 : 400, { code, message, details: null, hint: null });
    }
  }

  private async account(url: URL, { email = '', password = '' }: Body, send: (status: number, json?: unknown) => Promise<void>) {
    if (url.pathname.endsWith('/logout')) return send(204);
    const { rows } = await this.server.db.query<{ id: string; password: string }>('select id, password from auth.users where email = $1', [email]);
    const signup = url.pathname.endsWith('/signup');
    if (signup && rows[0]) return send(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
    if (!signup && rows[0]?.password !== password) {
      return send(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }
    const id = rows[0]?.id ?? (await this.server.user(email, password));
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    return send(200, {
      access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: id, exp, role: 'authenticated' })}.x`,
      refresh_token: id,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: exp,
      user: { id, email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    });
  }
}
