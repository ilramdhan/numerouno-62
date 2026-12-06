// HUD text: a view over the i18n tables (M1-E4-S08). Getters, so every read uses the current language.
import { t } from '../i18n';

export const STR = {
  get you() { return t('hud.you'); }, seat: (n: number) => t('hud.seat', { n }), cards: (n: number) => t('hud.cards', { n }), ticker: (n: number) => t('hud.ticker', { n }),
  get spectating() { return t('hud.spectating'); },
  get yourTurn() { return t('hud.yourTurn'); }, turnOf: (n: string) => t('hud.turnOf', { n }), get roundOver() { return t('hud.roundOver'); },
  get draw() { return t('hud.draw'); }, get pass() { return t('hud.pass'); }, get mercy() { return t('hud.mercy'); }, get out() { return t('hud.out'); },
  get called() { return t('hud.called'); }, get offender() { return t('hud.offender'); }, get ampun() { return t('hud.ampun'); },
  get ampunDisabled() { return t('hud.ampunDisabled'); }, get catch() { return t('hud.catch'); },
  stackTitle: (n: number) => t('hud.stackTitle', { n }), stackHint: (victim: string) => t('hud.stackHint', { victim }),
  get pickColor() { return t('hud.pickColor'); }, get pickDiscard() { return t('hud.pickDiscard'); }, get pickTarget() { return t('hud.pickTarget'); },
  get pickTop() { return t('hud.pickTop'); }, get cancel() { return t('hud.cancel'); },
  wins: (n: string) => t('hud.wins', { n }), get hand() { return t('hud.hand'); }, mercyOf: (c: number, l: number) => t('hud.mercyOf', { c, l }),
  get selectHint() { return t('hud.selectHint'); },
  get rejectTurn() { return t('hud.rejectTurn'); }, get rejectMatch() { return t('hud.rejectMatch'); }, rejectStack: (n: number) => t('hud.rejectStack', { n }),
  get colour() { return { red: t('colour.red'), yellow: t('colour.yellow'), green: t('colour.green'), blue: t('colour.blue') } as Record<string, string>; },
};
