import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { isAppleMobile, isInstalled, Segmented } from '../components/controls';
import { Icon } from '../components/Icon';
import { YourLists } from '../components/YourLists';
import {
  canShare,
  createHousehold,
  createInvite,
  explain,
  joinHousehold,
  leaveHousehold,
  me,
  removeMember,
  signIn,
  signOut,
  signUp,
  type Me,
} from '../data/cloud';
import { openedSpace as space } from '../data/db';
import { closeAllSpaces, closeSpace, hasOwnData, waitingElsewhere, type Bring } from '../data/household';
import { loadPeople, sendAll, stopSharing, syncNow, useSharing } from '../data/live';
import { listsHere } from '../data/space';
import { changes, startAgain, switchTo } from '../data/switching';

/** Signing in, the person's lists, and who is in the one that is open. */
export function SharingScreen({ code }: { code: string | undefined }) {
  const [who, setWho] = useState<Me | null | undefined>();
  const [problem, setProblem] = useState('');
  const look = () =>
    me().then(setWho, (e) => {
      setWho(null);
      // A shared list says so itself, and works without a signal.
      if (!space) setProblem(explain(e));
    });
  useEffect(() => {
    if (canShare) void look();
  }, []);

  return (
    <>
      <header className="top">
        <h1>Lists and sharing</h1>
        <a className="button small" href="#/list">
          Done
        </a>
      </header>
      {problem && <p className="error" role="alert">{problem}</p>}
      {!canShare ? (
        <section className="card panel">
          <p>This copy of the app was made without sharing. Everything stays on this phone.</p>
        </section>
      ) : who === undefined ? null : (
        <>
          <Lists who={who} />
          {who && <NewList who={who} code={code} />}
          {space ? (
            <Shared id={space.id} name={space.name} who={who} signedIn={() => void look().then(syncNow)} />
          ) : (
            who === null && (
              <>
                {code ? <Invited /> : <About />}
                <SignIn done={() => void look()} />
              </>
            )
          )}
          {who && <Account who={who} />}
        </>
      )}
    </>
  );
}

const WHAT = 'the lists, recipes, week, food at home, prices and receipts';

const About = () => (
  <section className="card panel">
    <h2>Several lists, and lists for all of you</h2>
    <p>
      With an account you can keep as many lists as you like. Whoever you invite to one sees and can change {WHAT}. Ticks appear on the other
      phones straight away, and wait on yours when there is no signal.
    </p>
    <p className="hint">Without an account everything stays on this phone, as before.</p>
  </section>
);

const Invited = () => (
  <section className="card panel">
    <h2>You have been invited</h2>
    <p>Make an account, or sign in, to join the shared list. You will see and can change {WHAT}.</p>
    {isAppleMobile() && !isInstalled() && (
      <p className="notice">
        On an iPhone, install the app first: tap Share, then Add to Home Screen. Then open it, go to Settings,
        Lists and sharing, and type the code there. Safari and the installed app do not share a sign-in.
      </p>
    )}
  </section>
);

/** Runs one request at a time and says in words what went wrong. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      await action();
    } catch (e) {
      setProblem(explain(e));
    } finally {
      setBusy(false);
    }
  };
  const error: ReactNode = problem && (
    <p className="error" role="alert">
      {problem}
    </p>
  );
  return { busy, run, error };
}

function SignIn({ done, known = false }: { done: () => void; known?: boolean }) {
  const [mode, setMode] = useState<'new' | 'known'>(known ? 'known' : 'new');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, run, error } = useAction();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      if (mode === 'known') await signIn(email.trim(), password);
      else if (!(await signUp(email.trim(), password))) {
        setSent(true);
        setMode('known');
        return;
      }
      done();
    });
  };
  return (
    <form className="card panel" onSubmit={submit}>
      <Segmented
        label="Account"
        value={mode}
        options={[
          ['new', 'New account'],
          ['known', 'Sign in'],
        ]}
        onChange={setMode}
      />
      {sent && (
        <p className="notice" role="status">
          We sent an email to {email}. Open it, confirm the address, then come back and sign in here.
        </p>
      )}
      <label className="stacked">
        Email
        <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="stacked">
        Password
        <input
          type="password"
          required
          minLength={mode === 'new' ? 8 : undefined}
          autoComplete={mode === 'new' ? 'new-password' : 'current-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {mode === 'new' && <p className="hint">At least 8 characters. Use one that you use nowhere else.</p>}
      {error}
      <button className="button primary wide" type="submit" disabled={busy}>
        {mode === 'new' ? 'Make an account' : 'Sign in'}
      </button>
    </form>
  );
}

/** All of the person's lists. Tap one to open it. */
function Lists({ who }: { who: Me | null }) {
  const { lists } = useSharing();
  const own = useLiveQuery(hasOwnData);
  const [bring, setBring] = useState(false);
  const { busy, run, error } = useAction();
  useEffect(() => {
    if (who) void run(async () => void (await loadPeople()));
  }, [who]);
  return (
    <>
      {/* An open list says so itself when there is no signal. */}
      {!space && error}
      {(lists?.length || listsHere().length > 0) && (
        <section className="card panel">
          <h2>Your lists</h2>
          <YourLists
            me={who?.id}
            busy={busy}
            open={(list) => void run(async () => void (await switchTo(list, bring ? 'everything' : 'nothing')))}
          />
          {!space && own && (
            <label className="check">
              <input type="checkbox" checked={bring} onChange={(e) => setBring(e.target.checked)} />
              Add what is on this phone to the list I open
            </label>
          )}
        </section>
      )}
    </>
  );
}

/** Starting a list, or joining somebody else's. The first one gets everything that is on the phone. */
function NewList({ who, code }: { who: Me; code: string | undefined }) {
  const { lists } = useSharing();
  const own = useLiveQuery(hasOwnData);
  const [shown, setShown] = useState(Boolean(code));
  const [way, setWay] = useState<'start' | 'join'>(code ? 'join' : 'start');
  const [name, setName] = useState<string | null>(null);
  const [listName, setListName] = useState<string | null>(null);
  const [typed, setTyped] = useState(code ?? '');
  const [bring, setBring] = useState(false);
  const [basics, setBasics] = useState(true);
  const { busy, run, error } = useAction();
  if (!lists) return null;

  const first = lists.length === 0;
  const known = lists.flatMap((l) => l.members).find((m) => m.id === who.id)?.name;
  const myName = name ?? known ?? '';
  const newName = listName ?? (first ? 'Our shopping' : '');

  const go = async (id: string, title: string, what: Bring) => {
    if (await switchTo({ id, name: title }, what)) return;
    // Not opened yet, but it is one of theirs now.
    await loadPeople();
    setShown(false);
  };
  const create = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const id = await createHousehold(newName, myName);
      await go(id, newName.trim(), first ? 'everything' : basics ? 'basics' : 'nothing');
    });
  };
  const join = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const id = await joinHousehold(typed, myName);
      const title = (await loadPeople()).find((l) => l.id === id)?.name ?? '';
      await go(id, title, bring ? 'everything' : 'nothing');
    });
  };

  if (!first && !shown) {
    return (
      <button className="button wide" type="button" onClick={() => setShown(true)}>
        <Icon name="plus" /> New list
      </button>
    );
  }
  const yourName = !known && (
    <label className="stacked">
      Your name, as the others see it
      <input required maxLength={40} autoComplete="given-name" value={myName} onChange={(e) => setName(e.target.value)} />
    </label>
  );
  return (
    <>
      <Segmented
        label="What to do"
        value={way}
        options={[
          ['start', first ? 'Start a list' : 'New list'],
          ['join', 'I have a code'],
        ]}
        onChange={setWay}
      />
      {way === 'join' ? (
        <form className="card panel" onSubmit={join}>
          <h2>Join a list</h2>
          <label className="stacked">
            The code you were given
            <input
              required
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="K7QM-2XPA"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
          {yourName}
          {!space && own && (
            <label className="check">
              <input type="checkbox" checked={bring} onChange={(e) => setBring(e.target.checked)} />
              Add what is on this phone to the shared list
            </label>
          )}
          {error}
          <button className="button primary wide" type="submit" disabled={busy}>
            Join
          </button>
          <p className="hint">
            {space
              ? `"${space.name}" stays as it is. You can change between them at any time.`
              : own && 'What is on this phone now is kept. You can go back to it at any time.'}
          </p>
        </form>
      ) : (
        <form className="card panel" onSubmit={create}>
          <h2>{first ? 'Start a list' : 'New list'}</h2>
          <label className="stacked">
            Its name
            <input
              required
              maxLength={60}
              autoComplete="off"
              placeholder="Such as Holiday or Party"
              value={newName}
              onChange={(e) => setListName(e.target.value)}
            />
          </label>
          {yourName}
          {!first && (
            <label className="check">
              <input type="checkbox" checked={basics} onChange={(e) => setBasics(e.target.checked)} />
              Copy my recipes and prices into it
            </label>
          )}
          {error}
          <button className="button primary wide" type="submit" disabled={busy}>
            {first ? 'Start sharing' : 'Make the list'}
          </button>
          <p className="hint">
            {first
              ? 'Everything on this phone goes into it. Then you can invite others.'
              : 'It starts without items, and only you see it until you invite someone.'}
          </p>
        </form>
      )}
    </>
  );
}

function Account({ who }: { who: Me }) {
  const { busy, run, error } = useAction();
  const out = () =>
    run(async () => {
      const left = (await sendAll()) + (await waitingElsewhere());
      const lost = left > 0 ? `${changes(left)} made here ${left === 1 ? 'has' : 'have'} not been sent and will be lost. ` : '';
      const question = `${lost}Sign out? Your lists are taken off this phone. Sign in again to get them back.`;
      if (listsHere().length > 0 && !window.confirm(question)) return;
      await stopSharing();
      await signOut();
      await closeAllSpaces();
      startAgain();
    });
  return (
    <section className="card panel">
      <p>Signed in as {who.email}</p>
      {error}
      <button className="button" type="button" disabled={busy} onClick={() => void out()}>
        Sign out
      </button>
    </section>
  );
}

/** The list that is open: who is in it, inviting and leaving. */
function Shared(props: { id: string; name: string; who: Me | null; signedIn: () => void }) {
  const { id, who } = props;
  const sharing = useSharing();
  const { household, state, waiting } = sharing;
  const [invite, setInvite] = useState('');
  const [copied, setCopied] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [keep, setKeep] = useState(true);
  const { busy, run, error } = useAction();
  // Somebody may be joining right now.
  useEffect(() => {
    const people = () => void loadPeople().catch(() => undefined);
    people();
    const timer = setInterval(people, 5000);
    return () => clearInterval(timer);
  }, []);
  const owner = household?.members.some((m) => m.id === who?.id && m.role === 'owner') ?? false;
  const alone = household?.members.length === 1;

  const link = `${window.location.origin}${window.location.pathname}#/join/${invite}`;
  const text = `Join our shopping list "${props.name}": ${link}\nOr type the code ${invite} in the app, under Settings, Lists and sharing.`;
  const send = async () => {
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      // Closed without sending. The code is still on the screen.
    }
  };

  if (state === 'removed') {
    return (
      <section className="card panel">
        <h2>You are no longer in "{props.name}"</h2>
        <p>The owner took you off it, or it was deleted. The list you had before is still on this phone.</p>
        <button
          className="button primary wide"
          type="button"
          onClick={() => void stopSharing().then(() => closeSpace(false)).then(() => startAgain())}
        >
          Back to my own list
        </button>
      </section>
    );
  }

  return (
    <>
      <section className="card panel">
        <h2>{household?.name ?? props.name}</h2>
        <p role="status">
          {state === 'up-to-date' && waiting === 0 && <span className="good">Everything is shared.</span>}
          {state === 'up-to-date' && waiting > 0 && `Sending ${changes(waiting)}.`}
          {state === 'starting' && 'Looking for changes.'}
          {state === 'no-signal' &&
            `No signal. ${waiting > 0 ? `${changes(waiting)} will be sent when there is one.` : 'You can carry on as usual.'}`}
          {state === 'signed-out' && `Sign in again to share. ${waiting > 0 ? `${changes(waiting)} waiting.` : ''}`}
          {state === 'error' && <span className="bad">{sharing.message}</span>}
        </p>
        {household && (
          <ul className="own">
            {household.members.map((m) => (
              <li key={m.id}>
                <span>
                  {m.name}
                  {m.id === who?.id && ' (you)'}
                  {m.role === 'owner' && <small> Owner</small>}
                </span>
                {owner && m.id !== who?.id && (
                  <button
                    className="button small"
                    type="button"
                    aria-label={`Remove ${m.name}`}
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        if (!window.confirm(`Remove ${m.name}? They no longer see the list or its changes.`)) return;
                        await removeMember(id, m.id);
                        await loadPeople();
                      })
                    }
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {error}
        {owner && !invite && (
          <button
            className="button primary wide"
            type="button"
            disabled={busy}
            onClick={() => void run(async () => setInvite(await createInvite(id)))}
          >
            <Icon name="plus" /> Invite someone
          </button>
        )}
        {invite && (
          <div className="invite">
            <p>This code lets one person in, within a week:</p>
            <output className="code">{invite}</output>
            <button className="button primary wide" type="button" onClick={() => void send()}>
              Send the invitation
            </button>
            {copied && <p className="good" role="status">Copied. Paste it in a message.</p>}
            <button className="button wide" type="button" onClick={() => (setInvite(''), setCopied(false))}>
              Hide the code
            </button>
          </div>
        )}
      </section>

      {state === 'signed-out' && <SignIn known done={props.signedIn} />}

      {who &&
        (leaving ? (
          <section className="card panel">
            <h2>Leave "{props.name}"?</h2>
            <p>
              {alone
                ? 'You are the only one in it, so the shared copy is deleted from the server.'
                : `The others keep it.${owner ? ' Whoever joined first becomes the owner.' : ''}`}
            </p>
            <label className="check">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
              Keep a copy on this phone
            </label>
            <div className="actions">
              <button
                className="button danger"
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    // The others get what was changed here last.
                    await sendAll();
                    await leaveHousehold(id);
                    await stopSharing();
                    await closeSpace(keep);
                    startAgain(listsHere().length > 0 ? '#/sharing' : undefined);
                  })
                }
              >
                Leave
              </button>
              <button className="button" type="button" onClick={() => setLeaving(false)}>
                Stay
              </button>
            </div>
          </section>
        ) : (
          <button className="button danger" type="button" onClick={() => setLeaving(true)}>
            Leave this list
          </button>
        ))}
    </>
  );
}
