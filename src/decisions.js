const OPEN = ['waiting', 'manual', 'send_failed'];

export const canDecide = (lead) => OPEN.includes(lead.status);

export function createDecisions({ store, delivery }) {
  const decidedAt = () => store.now().toISOString();

  async function deliver(lead, reply) {
    if (!delivery.active) return 'approved';
    const { ok, error = '' } = await delivery.send(lead, reply);
    const status = ok ? 'sent' : 'send_failed';
    store.log(lead.id, 'system', status, error);
    return status;
  }

  return {
    async approve(lead, reply) {
      const claimed = store.update(lead.id, { status: 'sending', final_reply: reply, decided_at: decidedAt() }, OPEN);
      if (!claimed) return 'taken';
      store.log(lead.id, 'person', 'approved', reply === lead.draft ? '' : 'بعد تعديل النص');
      const status = await deliver(lead, reply);
      store.update(lead.id, { status }, ['sending']);
      return status;
    },

    reject(lead, reason) {
      if (!store.update(lead.id, { status: 'rejected', decided_at: decidedAt() }, OPEN)) return 'taken';
      store.log(lead.id, 'person', 'rejected', reason);
      return 'rejected';
    },
  };
}
