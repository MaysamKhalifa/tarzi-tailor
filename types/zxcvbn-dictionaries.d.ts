// @zxcvbn-ts/language-en doesn't publish per-dictionary type declarations for
// its individual data files (only for the combined index) -- these deep
// imports are used in components/PasswordField.tsx to pull in only the
// dictionaries we need, skipping the rest of the package's public barrel.
declare module '@zxcvbn-ts/language-en/dist/commonWords.json.mjs' {
  const commonWords: string[]
  export default commonWords
}

declare module '@zxcvbn-ts/language-en/dist/firstnames.json.mjs' {
  const firstnames: string[]
  export default firstnames
}

declare module '@zxcvbn-ts/language-en/dist/lastnames.json.mjs' {
  const lastnames: string[]
  export default lastnames
}
