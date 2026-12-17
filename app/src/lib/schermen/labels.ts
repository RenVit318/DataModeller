// Fixed labels of the presentation layer (API 1 point 6: buttons, labels and headings are
// the UI's own text). Every judgement and role has a word and an icon, never colour alone
// (PSA 8.4, 8.9).
import type { Kanaal, Onderdeel, Oordeel, Rol, TestUitkomst, Verwachting } from '../diensten';

export const OORDELEN: Oordeel[] = ['Blokkade', 'Waarschuwing', 'Informatie'];

export const OORDEEL_ICOON: Record<Oordeel, string> = { Blokkade: '⛔', Waarschuwing: '⚠', Informatie: 'ℹ' };

export const ROL_ICOON: Record<Rol, string> = { Doorgeleverd: '⇉', 'Alleen input': '⇥', 'Intern berekend': '⚙', Berekend: 'ƒ' };

export const UITKOMST_ICOON: Record<TestUitkomst, string> = { Geslaagd: '✔', Mislukt: '✘', 'Niet gedraaid': '–' };

export const ONDERDEEL: Record<Onderdeel, string> = {
  afspraak: 'Afspraak',
  stroom: 'Stroom',
  gegevensverzameling: 'Gegevensverzameling',
  attribuut: 'Attribuut',
  eis: 'Kwaliteitseis',
  afleidingsregel: 'Afleidingsregel',
  testgeval: 'Testgeval',
  testgegevens: 'Testgegevens',
  export: 'Exporteren',
};

/** Order of the navigation (PSA 8.3), for sorting by part. */
export const ONDERDEEL_VOLGORDE: Onderdeel[] = Object.keys(ONDERDEEL) as Onderdeel[];

export const VERWACHTING: Record<Verwachting['soort'], string> = {
  slaagt: 'Slaagt',
  faalt: 'Faalt',
  nietVastgesteld: 'Niet vastgesteld',
  uitkomst: 'Uitkomst',
};

export const KANAAL: Record<Kanaal, string> = { Bericht: 'Bericht', Opvraging: 'Opvraging', Deskundigenbeoordeling: 'Deskundigenbeoordeling' };

/**
 * DM-050: a message that something is still missing ("nog te doen", it goes away by going on
 * with the work) as opposed to something that is wrong. Only how a message is shown depends
 * on it; its judgement and whether it stops the export stay as the services say.
 */
const NOG_TE_DOEN_META = /^meta-(gegevensverzameling-(naam|definitie)|attribuut-(naam|definitie)|berekend-zonder-regel|overbodig|eis-(oordeel|dimensie|naam|doel|melding|testgeval-slaagt|testgeval-faalt)|regel-(naam|testgeval)|stroom-(uitgever|beschrijving|titel|shapes)|dataproduct-(titel|beschrijving|uitgever))-/;
export const nogTeDoen = (m: { sleutel: string; tekst: string }): boolean =>
  NOG_TE_DOEN_META.test(m.sleutel) || m.sleutel.startsWith('regel-zonder-attribuut-') || /\b(is leeg|heeft geen|nog niet bekend)\b|^Kies /.test(m.tekst);
