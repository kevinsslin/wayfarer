import { describe, expect, it } from "vitest";
import { DEFAULT_MAP_SOURCE, safeAttribution } from "./map-sources";

describe("tile attribution", () => {
  it("keeps the default OpenStreetMap credit", () => {
    expect(safeAttribution(DEFAULT_MAP_SOURCE.attribution)).toBe('&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>');
  });

  it.each([
    ['Tiles <img src=x onerror="alert(1)">', "Tiles "],
    ['<a href="javascript:alert(1)">Bad</a> ok', "Bad ok"],
    ['<a href="https://x.test" onclick="alert(1)">X</a>', '<a href="https://x.test" target="_blank" rel="noopener">X</a>'],
    ["<script>alert(1)</script>Credit", "Credit"],
    ["<style>a{}</style><b>Bold</b> & co", "Bold &amp; co"],
    ["<!-- note -->Map &copy; 2026", "Map &copy; 2026"],
    ['<a href="https://a.test?x=1&amp;y=2">A</a>', '<a href="https://a.test?x=1&amp;y=2" target="_blank" rel="noopener">A</a>'],
    ['<a href=\'https://b.test\'>B', '<a href="https://b.test" target="_blank" rel="noopener">B</a>'],
    ["a < b > c", "a &lt; b &gt; c"],
    ["Plain credit", "Plain credit"],
  ])("reduces %s to text and links", (html, safe) => {
    expect(safeAttribution(html)).toBe(safe);
  });
});
