`f.js` is a copy of the real Fraudz browser tag (served at https://fraudz.io/f.js), so the tests run the
React bindings against the actual tag in jsdom. Refresh it when the tag changes:
`curl -s https://fraudz.io/f.js -o test/fixtures/f.js`
