// All giveaways of the website. The names are the ones the pages send along (gewinnspiel.js, gewinnspiel-admin.js).
import { birthday } from "./giveaway-birthday.mjs";
import { christmasEve } from "./giveaway-christmas.mjs";

export const GIVEAWAYS = { geburtstag: birthday, heiligabend: christmasEve };
