import {
  AuthRepository,
  RemoteReviewsRepository,
  FileStorage,
  GroupsRepository,
  localProfile,
} from '../core/domain/cloud';
export class LocalProfile implements AuthRepository {
  async current() {
    return localProfile;
  }
  async reset() {}
  async verifyEmail() {}
  async logout() {}
  async login() {
    throw Error('Для этой сборки выбран локальный режим');
  }
  signedIn() {
    return true;
  }
}
export class DisabledCloud implements RemoteReviewsRepository, GroupsRepository, FileStorage {
  private unavailable(): never {
    throw Error('Группы доступны после подключения Firebase');
  }
  async exchange(): Promise<never> {
    return this.unavailable();
  }
  async get(): Promise<never> {
    return this.unavailable();
  }
  async put(): Promise<never> {
    return this.unavailable();
  }
  async load(): Promise<never> {
    return this.unavailable();
  }
  async create(): Promise<never> {
    return this.unavailable();
  }
  async changeAssignments(): Promise<never> {
    return this.unavailable();
  }
  async publish(): Promise<never> {
    return this.unavailable();
  }
  async recall(): Promise<never> {
    return this.unavailable();
  }
  async attach(): Promise<never> {
    return this.unavailable();
  }
  async publishWordAudio(): Promise<never> {
    return this.unavailable();
  }
}
