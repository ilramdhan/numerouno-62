// M3-E5-S02 profile editor: display name + avatar picker (one <select> per slot, a 2D preview). Saves via POST /api/profile.
import { AVATAR_ACCS, AVATAR_COUNTS, AVATAR_FLAIRS, AVATAR_HAIRS, AVATAR_TOPS, AVATAR_SKINS, DEFAULT_AVATAR_ID, encodeAvatarId, parseAvatarId, MAX_NAME_LENGTH, type AvatarSlots } from '@numerouno/protocol';
import palette from '../../../assets/m1/avatars/palette.json';
import { el } from './dom';
import { locale, t } from '../i18n';
import { deleteAccount, exportAccount } from '../net/account';
import { fetchProfile, saveProfile, type Profile } from '../net/profile';

const SLOTS: { key: keyof AvatarSlots; ids: readonly string[] | number }[] = [
  { key: 'skin', ids: AVATAR_SKINS }, { key: 'hair', ids: AVATAR_HAIRS }, { key: 'hairVariant', ids: AVATAR_COUNTS.hairVariant },
  { key: 'top', ids: AVATAR_TOPS }, { key: 'colourway', ids: AVATAR_COUNTS.colourway }, { key: 'acc', ids: AVATAR_ACCS },
  { key: 'accVariant', ids: AVATAR_COUNTS.accVariant }, { key: 'flair', ids: AVATAR_FLAIRS },
];
const NAMED = { skin: 'skin', hair: 'hair', top: 'top', acc: 'acc', flair: 'flair' } as const;
const skinHex = (i: number) => palette.skin[i]!.hex;

/** The editor. `load()` fetches the profile; `onOff` runs when the server has no accounts. */
export function createAvatarPicker(onOff: () => void) {
  const root = el('div', 'profile-edit');
  const nameLbl = el('label', '', t('avatar.name'), { for: 'pf-name' });
  const name = el('input', 'menu-input', '', { id: 'pf-name', type: 'text', maxlength: String(MAX_NAME_LENGTH), autocomplete: 'nickname' });
  const hint = el('p', 'history-meta', t('avatar.cooldownHint'), { id: 'pf-hint' });
  name.setAttribute('aria-describedby', 'pf-hint');
  const fs = el('fieldset', 'profile-slots'); fs.append(el('legend', '', t('avatar.title')));
  const swatch = el('span', 'profile-swatch', '', { role: 'img' });
  const summary = el('p', 'history-meta', '', { 'aria-live': 'polite' });
  const status = el('p', 'menu-summary', '', { role: 'status' });
  const save = el('button', 'menu-btn', t('avatar.save'), { type: 'button' });
  const selects = new Map<keyof AvatarSlots, HTMLSelectElement>();
  for (const { key, ids } of SLOTS) {
    const id = `pf-${key}`, lbl = el('label', '', t(`avatar.slot.${key}`), { for: id }), sel = el('select', 'menu-input', '', { id });
    const n = typeof ids === 'number' ? ids : ids.length;
    for (let i = 0; i < n; i++) sel.append(el('option', '', typeof ids === 'number' ? t('avatar.variant', { n: i + 1 }) : t(`avatar.${NAMED[key as keyof typeof NAMED]}.${ids[i]}`), { value: String(i) }));
    sel.onchange = refresh;
    selects.set(key, sel);
    const row = el('div', 'profile-row'); row.append(lbl, sel); fs.append(row);
  }
  const slots = (): AvatarSlots => Object.fromEntries(SLOTS.map(s => [s.key, Number(selects.get(s.key)!.value)])) as unknown as AvatarSlots;
  function refresh(): void {
    const s = slots(), ok = !!parseAvatarId(encodeAvatarId(s));
    swatch.style.background = skinHex(s.skin);
    swatch.setAttribute('aria-label', `${t('avatar.preview')}: ${t(`avatar.skin.${AVATAR_SKINS[s.skin]}`)}`);
    summary.textContent = ok ? t('avatar.summary', { hair: t(`avatar.hair.${AVATAR_HAIRS[s.hair]}`), top: t(`avatar.top.${AVATAR_TOPS[s.top]}`), acc: t(`avatar.acc.${AVATAR_ACCS[s.acc]}`), flair: t(`avatar.flair.${AVATAR_FLAIRS[s.flair]}`) }) : t('avatar.clash');
    save.disabled = !ok;
  }
  function apply(p: Profile): void {
    name.value = p.displayName;
    const s = parseAvatarId(p.avatarId ?? DEFAULT_AVATAR_ID)!;
    for (const { key } of SLOTS) selects.get(key)!.value = String(s[key]);
    const locked = p.renameAvailableAt !== null;
    name.readOnly = locked;
    hint.textContent = locked ? t('avatar.locked', { date: new Date(p.renameAvailableAt!).toLocaleDateString(locale()) }) : t('avatar.cooldownHint');
    refresh();
  }
  save.onclick = async () => {
    save.disabled = true; status.classList.remove('bad'); status.textContent = '';
    const r = await saveProfile({ displayName: name.value, avatarId: encodeAvatarId(slots()) });
    if (r.kind === 'ok') { apply(r.profile); status.textContent = t('avatar.saved'); return; }
    refresh(); status.classList.add('bad');
    if (r.kind === 'off') return onOff();
    if (r.kind === 'cooldown') { hint.textContent = t('avatar.locked', { date: new Date(r.until).toLocaleDateString(locale()) }); name.readOnly = true; status.textContent = hint.textContent; return; }
    status.textContent = t(r.kind === 'bad' && r.error === 'name not allowed' ? 'avatar.badName' : 'avatar.error');
  };
  const prev = el('div', 'profile-preview'); prev.append(swatch, summary);
  // Your data (M4-E5-S01): JSON download and account erasure.
  const data = el('fieldset', 'profile-data'); data.append(el('legend', '', t('account.data')));
  const dataStatus = el('p', 'menu-summary', '', { role: 'status' });
  const dl = el('button', 'menu-btn', t('account.export'), { type: 'button' }), rm = el('button', 'menu-btn', t('account.delete'), { type: 'button' });
  dl.onclick = async () => {
    dataStatus.classList.remove('bad');
    const text = await exportAccount();
    if (text === null) { dataStatus.classList.add('bad'); dataStatus.textContent = t('account.error'); return; }
    const a = el('a', '', '', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: 'numerouno-data.json' });
    a.click(); URL.revokeObjectURL(a.href); dataStatus.textContent = t('account.exported');
  };
  rm.onclick = async () => {
    if (!confirm(t('account.confirm'))) return;
    if (await deleteAccount()) { location.reload(); return; }
    dataStatus.classList.add('bad'); dataStatus.textContent = t('account.error');
  };
  data.append(el('p', 'history-meta', t('account.dataHint')), dl, rm, dataStatus);
  root.append(nameLbl, name, hint, fs, prev, save, status, data);
  root.hidden = true;
  return {
    root,
    /** Fetches and shows the profile; stays hidden without a session. */
    async load(): Promise<void> {
      const p = await fetchProfile();
      root.hidden = !p;
      if (p) { apply(p); status.textContent = ''; }
    },
  };
}
