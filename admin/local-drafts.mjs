const collections = new Set(['horses', 'news', 'starts', 'sales', 'staff']);

export class LocalDraftStore {
  constructor(scope, storage) {
    this.prefix = 'stall-admin-draft:v1:' + encodeURIComponent(scope) + ':';
    this.storage = storage;
  }

  list() {
    try {
      const drafts = [];
      for (let index = 0; index < this.storage.length; index++) {
        const key = this.storage.key(index);
        if (!key?.startsWith(this.prefix)) continue;
        try {
          const draft = JSON.parse(this.storage.getItem(key));
          if (collections.has(draft.collection) && draft.record?.id &&
              Object.hasOwn(draft, 'baseRecord') &&
              typeof draft.id === 'string' && key === this.prefix + draft.id) {
            drafts.push(draft);
          }
        } catch { /* Leave an unreadable draft untouched. */ }
      }
      return drafts.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }

  write(draft) {
    if (!this.storage) throw new Error('Lokal lagring är avstängd.');
    this.storage.setItem(this.prefix + draft.id, JSON.stringify(draft));
  }

  remove(id) {
    this.storage?.removeItem(this.prefix + id);
  }
}
