import { describe, it, expect } from "vitest";
import { parseRepo } from "./parse.js";

describe("parseRepo", () => {
  it("accepts owner/repo", () =>
    expect(parseRepo("ali/project")).toEqual({ owner: "ali", repo: "project" }));
  it("accepts a full URL", () =>
    expect(parseRepo("https://github.com/ali/project.git")).toEqual({ owner: "ali", repo: "project" }));
  it("rejects bad input", () => expect(() => parseRepo("nope")).toThrow());
});
