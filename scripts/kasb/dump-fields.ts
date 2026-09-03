/** The field catalogue as JSON, for the translation step. */
import { FIELDS } from "../../src/data/kasb/it";

process.stdout.write(`${JSON.stringify(FIELDS, null, 2)}\n`);
