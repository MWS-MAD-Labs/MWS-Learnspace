import { describe, expect, it } from "vitest";
import { toCsv } from "#lib/utils/csv.ts";

const body = (rows: Parameters<typeof toCsv>[0]) => toCsv(rows).replace("﻿", "");

describe("toCsv", () => {
  it("starts with a byte order mark and ends every row with CRLF", () => {
    const csv = toCsv([["a", "b"], ["c", "d"]]);

    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv.slice(1)).toBe("a,b\r\nc,d\r\n");
  });

  it("writes numbers as they are and empty cells as nothing", () => {
    expect(body([[1, 66.7, null, "x"]])).toBe("1,66.7,,x\r\n");
    expect(body([[-5]])).toBe("-5\r\n");
  });

  it.each([
    ["a comma", "Putri, Alya", '"Putri, Alya"'],
    ["a quote", 'Al "Aly" Putri', '"Al ""Aly"" Putri"'],
    ["a line break", "line1\nline2", '"line1\nline2"'],
    ["a carriage return", "line1\rline2", '"line1\rline2"'],
  ])("quotes text with %s", (_, text, expected) => {
    expect(body([[text]])).toBe(`${expected}\r\n`);
  });

  it.each(["=SUM(A1)", "+1", "-1+1", "@cmd", "\tx"])("neutralises text that a spreadsheet would run as a formula: %j", (text) => {
    expect(body([[text]])).toBe(`'${text}\r\n`);
  });

  it("neutralises a formula first and quotes it after, when both apply", () => {
    expect(body([['=HYPERLINK("x","y")']])).toBe(`"'=HYPERLINK(""x"",""y"")"\r\n`);
  });

  it("leaves plain text and text with a dash inside alone", () => {
    expect(body([["Ana", "2400-123"]])).toBe("Ana,2400-123\r\n");
  });
});
