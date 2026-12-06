// Menu text: a view over the i18n tables (M1-E4-S08). Getters, so every read uses the current language.
import { t } from '../i18n';
import { KNOBS } from './rulesConfig';
import { ARENAS } from '../scene/layout';

export const MSTR = {
  get title() { return t('menu.title'); }, get pick() { return t('menu.pick'); }, get start() { return t('menu.start'); },
  get online() { return t('menu.online'); }, get back() { return t('menu.back'); }, get settings() { return t('menu.settings'); }, get reset() { return t('menu.reset'); },
  get deckTypes() { return t('menu.deckTypes'); }, get perColour() { return t('menu.perColour'); },
  defaultIs: (d: string) => t('menu.defaultIs', { d }),
  summaryInvalid: (n: number) => t('menu.summaryInvalid', { n }), get summaryOk() { return t('menu.summaryOk'); },
  rangeInt: (a: number, b: number) => t('menu.rangeInt', { a, b }), oneOf: (v: string) => t('menu.oneOf', { v }),
  get notBool() { return t('menu.notBool'); }, get count() { return t('menu.count'); },
  deckSmall: (n: number) => t('menu.deckSmall', { n }), get noNumber() { return t('menu.noNumber'); },
  get motion() { return t('menu.motion'); }, get muted() { return t('menu.muted'); }, get players() { return t('menu.players'); },
  get botMix() { return t('menu.botMix'); }, get arena() { return t('menu.arena'); }, get language() { return t('menu.language'); },
  get yes() { return t('menu.yes'); }, get no() { return t('menu.no'); },
  get motionOpt() { return { auto: t('motion.auto'), normal: t('motion.normal'), fast: t('motion.fast'), reduced: t('motion.reduced') } as Record<string, string>; },
  get botOpt() { return { mix: t('bot.mix'), santai: t('bot.santai'), lihai: t('bot.lihai'), kejam: t('bot.kejam') } as Record<string, string>; },
  get arenaOpt(): Record<string, string> { return Object.fromEntries(ARENAS.map(id => [id, t(`arena.${id}`)])); },
  get account() { return t('menu.account'); }, get profile() { return t('menu.profile'); }, get history() { return t('menu.history'); }, get board() { return t('menu.board'); }, get friends() { return t('menu.friends'); },
  get quality() { return t('menu.quality'); },
  get qualityOpt() { return { auto: t('motion.auto'), low: t('quality.low'), medium: t('quality.medium'), high: t('quality.high') } as Record<string, string>; },
  get langOpt() { return { id: t('lang.id'), en: t('lang.en') } as Record<string, string>; },
  get groups() { return { deck: t('group.deck'), mercy: t('group.mercy'), timing: t('group.timing'), scoring: t('group.scoring'), rules: t('group.rules') } as Record<string, string>; },
  get modes() {
    const m = (k: string): [string, string] => [t(`mode.${k}.name`), t(`mode.${k}.tag`)];
    return { normal: m('normal'), noMercy: m('noMercy'), expansion: m('expansion'), allWild: m('allWild'), custom: m('custom') } as Record<string, [string, string]>;
  },
  get knobs() { return Object.fromEntries(Object.keys(KNOBS).map(k => [k, t(`knob.${k}`)])) as Record<string, string>; },
  enumName: (key: string, v: unknown) => t(`knob.${key}.${v}`),
  cardName: (id: string) => t(`card.${id}`),
};
