import {
  CardReview,
  CardReviewsRepository,
  ReviewDraft,
  Transfer,
  TransferItem,
} from '../core/domain/card-reviews';
import { inject, Provider } from '@angular/core';
import { initializeApp, FirebaseOptions } from 'firebase/app';
import {
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  isSignInWithEmailLink,
  updatePassword,
  sendEmailVerification,
  onAuthStateChanged,
  getAuth,
  connectAuthEmulator,
  signInWithEmailAndPassword,
  signOut,
  getIdTokenResult,
} from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getDocsFromServer,
  collection,
  query,
  where,
  setDoc,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { getStorage, connectStorageEmulator, ref, getBlob, uploadBytes } from 'firebase/storage';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { region } from '../../../functions/region.json';
import { wordAudioPath } from '../modules/training/domain/word-audio';
import {
  ActiveProfile,
  WordAudio,
  AuthRepository,
  AdministrationRepository,
  InvitationsRepository,
  ProgressRepository,
  Directory,
  Invitation,
  InvitationEntry,
  InviteRequest,
  ManagementAction,
  FileStorage,
  GroupsRepository,
  RemoteReviewsRepository,
  Material,
  Group,
  Assignment,
  AssignmentAction,
  AssignmentMessage,
  Summary,
  Profile,
  canTeach,
  emptyClass,
} from '../core/domain/cloud';
import { Change } from '../modules/training/domain/study';
import {
  Submission,
  WrittenWorkRepository,
  WorkTarget,
  WriteRequest,
} from '../core/domain/written-work';
import {
  Discussion,
  OutgoingQuestion,
  QuestionsRepository,
  QuestionThread,
} from '../core/domain/questions';

export function firebaseProviders(config: {
  firebase: FirebaseOptions;
  emulators?: boolean;
}): Provider[] {
  const app = initializeApp(config.firebase);
  const auth = getAuth(app),
    db = getFirestore(app),
    storage = getStorage(app),
    fn = getFunctions(app, region);
  if (
    config.emulators &&
    ['127.0.0.1', 'localhost'].includes(location.hostname) &&
    config.firebase.projectId?.startsWith('demo-')
  ) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8088);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
    connectFunctionsEmulator(fn, '127.0.0.1', 5001);
  }
  const call = async <T>(name: string, data: object) =>
    (await httpsCallable<object, T>(fn, name)(data)).data;
  type WireWork = Omit<Submission, 'clips'> & {
    clips?: { taskId: string; type: string; data: string }[];
  };
  function decodeWork({ clips, ...work }: WireWork): Submission {
    if (!clips) return work;
    return {
      ...work,
      clips: clips.map(({ taskId, type, data }) => ({
        taskId,
        blob: new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type }),
      })),
    };
  }
  class FirebaseWrittenWork implements WrittenWorkRepository {
    async get(target: WorkTarget) {
      const row = await call<WireWork | null>('writtenWork', { ...target, action: 'get' });
      return row && decodeWork(row);
    }
    async submit({ clips, ...request }: WriteRequest) {
      const encoded = await Promise.all(
        (clips ?? []).map(async ({ taskId, blob }) => {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let raw = '';
          for (let i = 0; i < bytes.length; i += 8192)
            raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
          return { taskId, type: blob.type, data: btoa(raw) };
        }),
      );
      return decodeWork(
        await call<WireWork>('writtenWork', { ...request, clips: encoded, action: 'submit' }),
      );
    }
    async comment(request: WriteRequest) {
      return decodeWork(await call<WireWork>('writtenWork', { ...request, action: 'comment' }));
    }
  }
  class FirebaseAuthRepository implements AuthRepository {
    async current(onSessionEnd: () => void) {
      await auth.authStateReady();
      const u = auth.currentUser;
      if (!u) return null;
      const stop = onAuthStateChanged(auth, (next) => {
        if (next?.uid !== u.uid) {
          stop();
          onSessionEnd();
        }
      });
      const key = 'profile:' + u.uid;
      const cached = localStorage.getItem(key);
      const offline = () => (cached ? (JSON.parse(cached) as Profile) : null);
      if (!navigator.onLine) return offline();
      try {
        const snap = await getDocFromServer(doc(db, 'profiles', u.uid));
        const p = snap.data() as (Profile & { sessionCutoff?: number }) | undefined;
        if (!p || !p.status || p.status === 'pending') {
          localStorage.removeItem(key);
          return null;
        }
        const claims = (await getIdTokenResult(u)).claims;
        if (p.status !== 'active' || Number(claims.auth_time) <= (p.sessionCutoff || 0)) {
          localStorage.removeItem(key);
          localStorage.removeItem('class:' + p.id);
          await signOut(auth);
          return null;
        }
        if (!claims['email_verified']) return null;
        localStorage.setItem(key, JSON.stringify(p));
        return p;
      } catch (e) {
        if ((e as { code: string }).code === 'unavailable') return offline();
        localStorage.removeItem(key);
        throw e;
      }
    }
    signedIn() {
      return !!auth.currentUser;
    }
    async login(email: string, password: string) {
      await signInWithEmailAndPassword(auth, email, password);
    }
    async verifyEmail() {
      const user = auth.currentUser;
      if (!user) throw Error('Сначала войдите в профиль');
      await user.reload();
      if (user.emailVerified) throw Error('Адрес уже подтверждён');
      await sendEmailVerification(user);
    }
    async reset(email: string) {
      await sendPasswordResetEmail(auth, email);
    }
    async logout() {
      if (auth.currentUser) {
        const key = 'profile:' + auth.currentUser.uid;
        const cached = localStorage.getItem(key);
        localStorage.removeItem(key);
        if (cached) {
          try {
            localStorage.removeItem('class:' + JSON.parse(cached).id);
          } catch {
            /* Ignore invalid cache. */
          }
        }
      }
      await signOut(auth);
    }
  }
  // Match a remembered address only to the same invitation. Never derive it from a URL.
  const setupKey = 'kb-last-setup';
  async function fingerprint(token: string) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  class FirebaseInvitations implements InvitationsRepository {
    describe(token: string) {
      return call<InvitationEntry>('join', { action: 'describe', token });
    }
    async sendSetup(token: string, email: string) {
      const setup = await call<string>('join', { action: 'prepare', token, email, newOnly: true });
      if (!/^[a-f0-9]{64}$/.test(setup)) throw Error('Ссылка недействительна');
      const target = new URL('/group', location.origin);
      target.searchParams.set('setup', setup);
      target.searchParams.set('ngsw-bypass', '1');
      auth.languageCode = 'ru';
      await sendSignInLinkToEmail(auth, email, { url: target.href, handleCodeInApp: true });
      try {
        const id = await fingerprint('setup.' + setup);
        localStorage.setItem(setupKey, JSON.stringify({ id, email, until: Date.now() + 3600000 }));
      } catch {
        /* A new browser or unavailable storage only requires re-entering the address. */
      }
    }
    async setupEmail(link: string, token: string) {
      if (!isSignInWithEmailLink(auth, link)) return null;
      try {
        const record = JSON.parse(localStorage.getItem(setupKey) || 'null');
        if (record?.until <= Date.now()) localStorage.removeItem(setupKey);
        if (
          record?.until > Date.now() &&
          record.id === (await fingerprint(token)) &&
          typeof record.email === 'string'
        )
          return record.email as string;
      } catch {
        /* Ask the recipient to enter their own address. */
      }
      return '';
    }
    async completeSetup(token: string, link: string, email: string, password: string) {
      await call('join', { action: 'prepare', token, email, newOnly: true });
      const { user } = await signInWithEmailLink(auth, email, link);
      try {
        await updatePassword(user, password);
      } catch {
        await signOut(auth);
        throw Error('Не удалось установить пароль. Запросите новое письмо и попробуйте ещё раз.');
      }
      localStorage.removeItem(setupKey);
    }
    create(d: InviteRequest) {
      return call<string>('invite', { ...d, action: 'create' });
    }
    list() {
      return call<Invitation[]>('invite', { action: 'list' });
    }
    revoke(id: string) {
      return call<void>('invite', { action: 'revoke', id });
    }
    async accept(token: string) {
      await this.confirmEmail();
      return call<string>('join', { token });
    }
    async preview(token: string) {
      await this.confirmEmail();
      return call<Pick<Invitation, 'title' | 'role' | 'invitedBy'>>('join', {
        token,
        preview: true,
      });
    }
    private async confirmEmail() {
      const u = auth.currentUser;
      if (!u) throw Error('Сначала войдите в аккаунт');
      await u.reload();
      if (!u.emailVerified)
        throw Error('Подтвердите почту по ссылке из письма и повторите попытку.');
      await u.getIdToken(true);
    }
  }
  class FirebaseAdmin implements AdministrationRepository {
    list() {
      return call<Directory>('addMember', { action: 'list' });
    }
    change(d: ManagementAction) {
      return call<void>('addMember', d);
    }
  }
  class FirebaseQuestions implements QuestionsRepository {
    list() {
      return call<QuestionThread[]>('questions', { action: 'list' });
    }
    open(id: string) {
      return call<Discussion>('questions', { action: 'open', id });
    }
    send({ id, owner, thread, target, page, text }: OutgoingQuestion) {
      return call<string>('questions', {
        action: 'send',
        id,
        owner,
        target,
        page,
        text,
        ...(thread && { thread }),
      });
    }
    read(id: string, seq: number) {
      return call<void>('questions', { action: 'read', id, seq });
    }
    hide(id: string) {
      return call<void>('questions', { action: 'hide', id });
    }
  }
  class FirebaseProgress implements ProgressRepository {
    report(group: string, data: Summary) {
      return call<void>('report', { group, ...data });
    }
  }
  class FirebaseReviews implements RemoteReviewsRepository {
    private cursors = new Map<string, Timestamp>();
    async exchange(owner: string, changes: Change[]) {
      const entries = collection(db, 'users', owner, 'events');
      for (let i = 0; i < changes.length; i += 400) {
        const batch = writeBatch(db);
        for (const e of changes.slice(i, i + 400))
          batch.set(doc(entries, e.id), { ...e, receivedAt: serverTimestamp() });
        await batch.commit();
      }
      // Use server time for replication, never the study clocks of offline devices.
      const cursor = this.cursors.get(owner);
      const all = await getDocsFromServer(
        cursor ? query(entries, where('receivedAt', '>=', cursor)) : entries,
      );
      let newest = cursor;
      const events = all.docs.map((d) => {
        const { receivedAt, ...event } = d.data();
        if (receivedAt instanceof Timestamp && (!newest || receivedAt.valueOf() > newest.valueOf()))
          newest = receivedAt;
        return event as Change;
      });
      // Advance only after IndexedDB commits. Inclusive read handles simultaneous timestamps.
      return {
        changes: events,
        confirm: () => {
          if (newest) this.cursors.set(owner, newest);
        },
      };
    }
  }
  class FirebaseFiles implements FileStorage {
    get(path: string) {
      return getBlob(ref(storage, path));
    }
    async put(path: string, file: Blob) {
      await uploadBytes(ref(storage, path), file);
    }
  }
  const files = new FirebaseFiles();
  class FirebaseCardReviews implements CardReviewsRepository {
    coverage(admin: boolean) {
      return call<string[]>('cardReviews', { action: 'coverage', admin });
    }
    check(word: string, checked: boolean) {
      return call<void>('cardReviews', { action: 'check', word, checked });
    }
    purgeAudio(id: string, version: number) {
      return call<void>('cardReviews', { action: 'purgeAudio', id, version });
    }
    issue(items: TransferItem[]) {
      return call<Transfer & { token: string }>('cardReviews', { action: 'grant', items });
    }
    transfers() {
      return call<Transfer[]>('cardReviews', { action: 'grants' });
    }
    revoke(id: string) {
      return call<void>('cardReviews', { action: 'revoke', id });
    }
    private profile = inject(ActiveProfile);
    list(admin: boolean) {
      return call<CardReview[]>('cardReviews', { action: 'list', admin });
    }
    async send(data: ReviewDraft, attachments: File[]) {
      const author = this.profile.require().id;
      const uploaded = [];
      for (const file of attachments) {
        const id = crypto.randomUUID();
        await files.put('reviewInbox/' + author + '/' + id, file);
        const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        const sha256 = Array.from(new Uint8Array(bytes), (x) =>
          x.toString(16).padStart(2, '0'),
        ).join('');
        uploaded.push({ id, name: file.name, sha256 });
      }
      return call<string>('cardReviews', {
        ...data,
        action: data.id ? 'change' : 'create',
        files: uploaded,
      });
    }
    read(item: CardReview) {
      return call<void>('cardReviews', { action: 'read', id: item.id, version: item.version });
    }
  }
  class FirebaseGroups implements GroupsRepository {
    private profile = inject(ActiveProfile);
    // Each word has one current take. Fetch only replacements after the first sync.
    private recordings = new Map<string, { takes: Map<string, WordAudio>; cursor?: Timestamp }>();
    private async readAudio(group: string) {
      const state = this.recordings.get(group) ?? { takes: new Map<string, WordAudio>() };
      const items = collection(db, 'groups', group, 'wordAudio');
      const snapshot = await getDocsFromServer(
        state.cursor ? query(items, where('publishedAt', '>=', state.cursor)) : items,
      );
      for (const row of snapshot.docs) {
        const { id, author, name, publishedAt } = row.data();
        if (!(publishedAt instanceof Timestamp)) continue;
        state.takes.set(row.id, {
          group,
          word: row.id,
          id,
          author,
          name,
          publishedAt: publishedAt.toMillis(),
        });
        if (!state.cursor || publishedAt.valueOf() > state.cursor.valueOf())
          state.cursor = publishedAt;
      }
      this.recordings.set(group, state);
      return state.takes.values();
    }
    async load(u: Profile) {
      const result = emptyClass();
      result.wordAudio = [];
      const shared = await getDocsFromServer(collection(db, 'bookAudio'));
      result.bookAudio = shared.docs.map((row) => ({
        word: row.id,
        id: row.data()['id'],
        publishedAt: row.data()['publishedAt'],
        source: 'book' as const,
        group: '',
        author: '',
        name: 'Учебник',
      }));
      const groups = await getDocsFromServer(
        u.admin
          ? collection(db, 'groups')
          : query(collection(db, 'groups'), where('access', 'array-contains', u.id)),
      );
      for (const group of groups.docs) {
        const g = group.data() as Group;
        result.groups.push(g);
        if (g.teacher === u.id || g.members.some((m) => m.id === u.id))
          result.wordAudio.push(...(await this.readAudio(g.id)));
        const path = 'groups/' + group.id + '/';
        const read = async <T>(key: string, own = false) => {
          const c = collection(db, path + key);
          const docs = await getDocsFromServer(own ? query(c, where('student', '==', u.id)) : c);
          return docs.docs.map((d) => d.data() as T);
        };
        result.work.push(...(await read<Assignment>('work')));
        if (g.teacher === u.id && canTeach(u, g)) {
          const trash = await read<Assignment>('workTrash');
          (result.trash ??= []).push(
            ...trash.filter((a) => a.deletedAt && a.deletedAt > Date.now() - 30 * 86400000),
          );
        }
        const materials = await read<Material>('materials');
        for (const m of materials) {
          if (m.group !== group.id || typeof m.title !== 'string' || typeof m.id !== 'string')
            continue;
          if (!Number.isInteger(m.lesson) || typeof m.path !== 'string') continue;
          if (m.path && (m.path !== path + m.id || typeof m.mime !== 'string')) continue;
          if (!m.path && typeof m.url !== 'string') continue;
          result.materials.push(m);
        }
        result.scores.push(
          ...(await read<Summary>('scores', !canTeach(u, g))).map((score) => ({
            ...score,
            group: g.id,
          })),
        );
      }
      for (const id of this.recordings.keys())
        if (!result.groups.some((g) => g.id === id)) this.recordings.delete(id);
      return result;
    }
    async create(title: string, requestId: string) {
      // The first attempt may already have committed. Retry once with the same ID.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await call<string>('createGroup', { title, requestId });
        } catch (e) {
          const code = (e as { code?: string }).code;
          if (
            code !== 'functions/deadline-exceeded' &&
            code !== 'functions/unavailable' &&
            code !== 'functions/internal'
          )
            throw e;
          if (!navigator.onLine) break;
        }
      }
      throw Error(
        'Не удалось подтвердить создание группы. Проверьте соединение и повторите попытку.',
      );
    }
    async publish(work: Assignment, message?: AssignmentMessage) {
      await call('assignments', {
        action: 'publish',
        group: work.group,
        items: [work],
        message: message ?? null,
      });
    }
    async recall(work: Assignment, draftId?: string) {
      await call('assignments', {
        action: 'recall',
        group: work.group,
        items: [{ group: work.group, id: work.id, revision: work.revision ?? 0 }],
        draftId: draftId ?? null,
      });
    }
    async changeAssignments(
      action: AssignmentAction,
      group: string,
      items: Assignment[],
      message?: AssignmentMessage,
    ) {
      await call('assignments', { action, group, items, message: message ?? null });
    }
    async attach(m: Material, file?: File) {
      if (file) await files.put(m.path, file);
      await setDoc(doc(db, 'groups', m.group, 'materials', m.id), m);
    }
    async publishWordAudio(group: string, word: string, id: string, file: File) {
      const { id: author, name } = this.profile.require();
      // Upload a new object first so a failed upload leaves the previous take playable.
      await files.put(wordAudioPath({ group, word, author, id }), file);
      await setDoc(doc(db, 'groups', group, 'wordAudio', word), {
        id,
        author,
        name,
        publishedAt: serverTimestamp(),
      });
    }
  }
  return [
    { provide: CardReviewsRepository, useClass: FirebaseCardReviews },
    { provide: WrittenWorkRepository, useClass: FirebaseWrittenWork },
    { provide: InvitationsRepository, useClass: FirebaseInvitations },
    { provide: AdministrationRepository, useClass: FirebaseAdmin },
    { provide: ProgressRepository, useClass: FirebaseProgress },
    { provide: QuestionsRepository, useClass: FirebaseQuestions },
    { provide: AuthRepository, useClass: FirebaseAuthRepository },
    { provide: FileStorage, useClass: FirebaseFiles },
    { provide: RemoteReviewsRepository, useClass: FirebaseReviews },
    { provide: GroupsRepository, useClass: FirebaseGroups },
  ];
}
