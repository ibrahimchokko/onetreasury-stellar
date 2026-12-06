import { toCsv } from "../src/lib/csv";

test("csv escapes commas, quotes and newlines", () => {
  const csv = toCsv([{ a: "x,y", b: 'say "hi"', c: 5n }, { a: "line\nbreak", b: "", c: 1 }]);
  expect(csv).toBe('a,b,c\n"x,y","say ""hi""",5\n"line\nbreak",,1');
  expect(toCsv([])).toBe("");
});
