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
  async createMember() {
    throw Error('Подключите Firebase');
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
  async invite(): Promise<never> {
    return this.unavailable();
  }
  async join(): Promise<never> {
    return this.unavailable();
  }
  async create(): Promise<never> {
    return this.unavailable();
  }
  async report(): Promise<never> {
    return this.unavailable();
  }
  async publish(): Promise<never> {
    return this.unavailable();
  }
  async attach(): Promise<never> {
    return this.unavailable();
  }
}
