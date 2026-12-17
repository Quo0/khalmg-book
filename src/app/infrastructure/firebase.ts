import { Provider } from '@angular/core';
import { initializeApp, FirebaseOptions } from 'firebase/app';
import {
  sendPasswordResetEmail,
  sendEmailVerification,
  onAuthStateChanged,
  getAuth,
  connectAuthEmulator,
  signInWithEmailAndPassword,
  signOut,
  createUserWithEmailAndPassword,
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
import {
  AuthRepository,
  FileStorage,
  GroupsRepository,
  RemoteReviewsRepository,
  Material,
  Group,
  Assignment,
  Summary,
  Profile,
  emptyClass,
} from '../core/domain/cloud';
import { Change } from '../modules/training/domain/study';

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
      if (cached && !navigator.onLine) return JSON.parse(cached) as Profile;
      try {
        const snap = await getDocFromServer(doc(db, 'profiles', u.uid));
        const p = snap.exists()
          ? (snap.data() as Profile)
          : await call<Profile>('registerProfile', {});
        localStorage.setItem(key, JSON.stringify(p));
        return p;
      } catch (e) {
        if (cached) return JSON.parse(cached) as Profile;
        throw e;
      }
    }
    async login(email: string, password: string, register = false) {
      await (register ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(
        auth,
        email,
        password,
      );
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
      await signOut(auth);
    }
    async createMember(email: string, name: string, teacher: boolean, group: string) {
      await call('addMember', { email, name, teacher, group });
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
  class FirebaseGroups implements GroupsRepository {
    async load(u: Profile) {
      const result = emptyClass();
      const groups = await getDocsFromServer(
        query(collection(db, 'groups'), where('access', 'array-contains', u.id)),
      );
      for (const group of groups.docs) {
        const g = group.data() as Group;
        result.groups.push(g);
        const path = 'groups/' + group.id + '/';
        const read = async <T>(key: string, own = false) => {
          const c = collection(db, path + key);
          const docs = await getDocsFromServer(own ? query(c, where('student', '==', u.id)) : c);
          return docs.docs.map((d) => d.data() as T);
        };
        result.work.push(...(await read<Assignment>('work')));
        result.materials.push(...(await read<Material>('materials')));
        result.scores.push(
          ...(await read<Summary>('scores', g.teacher !== u.id)).map((score) => ({
            ...score,
            group: g.id,
          })),
        );
      }
      return result;
    }
    async create(title: string) {
      await call('createGroup', { title });
    }
    invite(group: string) {
      return call<string>('invite', { group });
    }
    async join(token: string) {
      await call('join', { token });
    }
    async publish(work: Assignment) {
      await setDoc(doc(db, 'groups', work.group, 'work', work.id), work);
    }
    async report(g: string, data: Summary) {
      await setDoc(doc(db, 'groups', g, 'scores', data.assignment + '_' + data.student), data);
    }
    async attach(m: Material, file?: File) {
      if (file) await files.put(m.path, file);
      await setDoc(doc(db, 'groups', m.group, 'materials', m.id), m);
    }
  }
  return [
    { provide: AuthRepository, useClass: FirebaseAuthRepository },
    { provide: FileStorage, useClass: FirebaseFiles },
    { provide: RemoteReviewsRepository, useClass: FirebaseReviews },
    { provide: GroupsRepository, useClass: FirebaseGroups },
  ];
}
