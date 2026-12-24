interface Store<T> { get(id: string): Promise<T | undefined>; put(v: T): void }

abstract class Base<T extends object> implements Store<T> {
  protected items = new Map<string, T>()
  abstract put(v: T): void
  async get(id: string): Promise<T | undefined> { return this.items.get(id) }
}

@Injectable()
export class UserStore extends Base<User> implements Disposable {
  constructor(private readonly log: Logger) { super() }
  put(v: User): void {
    if (!v.id) { throw new Error('no id') }
    for (const k of Object.keys(v)) { this.log.info(k) }
    this.items.set(v.id, v)
  }
  [Symbol.dispose](): void {}
}

type User = { id: string; name?: string }
export function make<T extends object>(s: Store<T>): Store<T> { return s }
