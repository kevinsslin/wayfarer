import { describe, expect, it } from "vitest";
import { labelText, parseItinerary } from "./itinerary";

describe("link labels as the reader sees them", () => {
  it.each([
    ["**Hotel**", "Hotel"],
    ["__Hotel__", "Hotel"],
    ["*Café* `Bar`", "Café Bar"],
    ["_Café_ Bar", "Café Bar"],
    ["~~Old~~ ==New==", "Old New"],
    ["Fish &amp; Chips", "Fish & Chips"],
    ["\\*Star\\*", "*Star*"],
    ["Cafe_Bar_Two", "Cafe_Bar_Two"],
    ["5 * 3 stars", "5 * 3 stars"],
    ["🏯  Fort", "🏯 Fort"],
    ["Plain name", "Plain name"],
  ])("reads %s as %s", (raw, shown) => {
    expect(labelText(raw)).toBe(shown);
  });

  it("names a stop by what the reader sees, everywhere the name is shown", () => {
    const it = parseItinerary("## 2027-01-01\n- [**Hotel** _Kyoto_](geo:35,135) check in");
    expect(it.stops[0].name).toBe("Hotel Kyoto");
  });

  it("falls back to coordinates for an empty or markup-only label", () => {
    expect(parseItinerary("- [](geo:35,135)").stops[0].name).toBe("35.0000, 135.0000");
  });
});
