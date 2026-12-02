// shared/chess-rules.ts dan shared/countries.ts memakai pembungkus UMD (`module.exports`) supaya server
// (CommonJS) dan bundel web memakai satu sumber. Deklarasi ini hanya agar tsc mengenali `module`.
declare var module: any;
