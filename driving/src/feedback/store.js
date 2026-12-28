// Geri bildirim kayıtlarını Supabase'e yollar. İnternet yoksa tarayıcıda bekletir, sonraki açılışta yeniden dener.
// Buradaki anahtar gizli değildir: yalnızca yeni kayıt eklemeye yarar, kayıtları okuyamaz (docs/geri-bildirim.sql).
export const SERVER = { url: 'https://vmwceojbijywvrdafmvs.supabase.co', key: 'sb_publishable_Yj8raw35SBm3XbPoq8bWLw_jEGF1Xir' };
const KEY = 'artvin-rider-feedback-v1', MAX_WAITING = 8;

export function createStore({ server = SERVER, storage = globalThis.localStorage, request = (...a) => fetch(...a) } = {}) {
  let waiting = [], flushing = null;
  try { const old = JSON.parse(storage.getItem(KEY)); if (Array.isArray(old)) waiting = old; } catch { /* saklama kapalı ya da bozuk */ }
  const save = () => { try { storage.setItem(KEY, JSON.stringify(waiting)); return true; } catch { return false; } };

  async function post(entry) {
    try {
      const r = await request(`${server.url}/rest/v1/feedback`, {
        method: 'POST', headers: { apikey: server.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(entry), signal: AbortSignal.timeout(25000),
      });
      return r.ok || r.status === 409; // 409: bu kayıt önceki denemede ulaşmış
    } catch { return false; }
  }

  return {
    get waiting() { return waiting.length; },
    /** 'sent': ulaştı, 'waiting': tarayıcıda bekliyor, 'failed': ne gönderildi ne saklandı */
    async send(entry) {
      if (await post(entry)) return 'sent';
      if (waiting.length >= MAX_WAITING) return 'failed';
      waiting.push(entry); if (save()) return 'waiting';
      waiting.pop(); save(); return 'failed';
    },
    /** Bekleyenleri yollar; kaçının ulaştığını döndürür */
    flush() {
      return flushing ??= (async () => {
        let sent = 0;
        for (const e of [...waiting]) if (await post(e)) { sent++; waiting = waiting.filter((w) => w !== e); save(); }
        return sent;
      })().finally(() => { flushing = null; });
    },
  };
}
