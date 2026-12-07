// Deliberate cycle: helper -> util -> helper
import { util } from "./util";
export const helper = () => util() + 1;
