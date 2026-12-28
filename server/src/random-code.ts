import { randomInt } from "node:crypto";
import { CODE_LENGTH, CODE_LETTERS } from "@fest/shared";

// For passes. 30^12 possible codes (about 59 bits), so guessing one through the website is hopeless.
export const randomCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
