import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeUrl, sanitizeHandle } from "../lib/showcase-url.ts";

describe("sanitizeHandle", () => {
  it("removes leading @ characters", () => {
    assert.strictEqual(sanitizeHandle("@priyasharma"), "priyasharma");
    assert.strictEqual(sanitizeHandle("@@@priyasharma"), "priyasharma");
  });

  it("normalizes uppercase and mixed-case handles", () => {
    assert.strictEqual(sanitizeHandle("Priya_Sharma.Official"), "priya_sharma.official");
  });

  it("strips illegal characters (HTML tags, script tags, spaces, symbols)", () => {
    assert.strictEqual(sanitizeHandle("priya<script>alert(1)</script>"), "priyascriptalert1script");
    assert.strictEqual(sanitizeHandle("priya sharma!#$"), "priyasharma");
  });

  it("truncates handles exceeding 30 characters", () => {
    const longHandle = "a".repeat(40);
    assert.strictEqual(sanitizeHandle(longHandle).length, 30);
  });

  it("handles empty or whitespace-only inputs", () => {
    assert.strictEqual(sanitizeHandle(""), "");
    assert.strictEqual(sanitizeHandle("   "), "");
    assert.strictEqual(sanitizeHandle("@@@"), "");
  });
});

describe("normalizeUrl - Security & Validation", () => {
  describe("Valid Instagram URLs", () => {
    it("accepts valid https://instagram.com URL", () => {
      const input = "https://instagram.com/priyasharma";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://instagram.com/priyasharma");
    });

    it("accepts valid https://www.instagram.com URL with trailing slash", () => {
      const input = "https://www.instagram.com/priyasharma/";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://www.instagram.com/priyasharma/");
    });

    it("accepts valid URL with query parameters", () => {
      const input = "https://instagram.com/priyasharma?igsh=abc123";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://instagram.com/priyasharma?igsh=abc123");
    });
  });

  describe("Malicious Domains & Protocols", () => {
    it("rejects insecure HTTP instagram URL and falls back to safe HTTPS", () => {
      const input = "http://instagram.com/priyasharma";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://instagram.com/priyasharma");
    });

    it("rejects phishing/attacker domain mimicking instagram", () => {
      const input = "https://evil-instagram.com/priyasharma";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://instagram.com/priyasharma");
    });

    it("rejects subdomain spoofing (attacker domain as TLD)", () => {
      const input = "https://instagram.com.attacker.com/stealer";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://instagram.com/priyasharma");
    });

    it("rejects arbitrary external domains", () => {
      const input = "https://google.com/search?q=instagram";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://instagram.com/priyasharma");
    });
  });

  describe("Dangerous Schemes & Malformed Inputs", () => {
    it("rejects javascript: URLs (XSS prevention)", () => {
      const input = "javascript:alert(document.domain)";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://instagram.com/priyasharma");
    });

    it("rejects data: URLs", () => {
      const input = "data:text/html,<script>alert(1)</script>";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://instagram.com/priyasharma");
    });

    it("rejects relative paths", () => {
      const input = "/priyasharma";
      assert.strictEqual(normalizeUrl(input, "priyasharma"), "https://instagram.com/priyasharma");
    });

    it("rejects malformed URLs without protocol or host", () => {
      assert.strictEqual(normalizeUrl("not-a-url", "priyasharma"), "https://instagram.com/priyasharma");
      assert.strictEqual(normalizeUrl("https://", "priyasharma"), "https://instagram.com/priyasharma");
      assert.strictEqual(normalizeUrl("://bad", "priyasharma"), "https://instagram.com/priyasharma");
    });

    it("falls back to handle when URL is empty or null", () => {
      assert.strictEqual(normalizeUrl("", "priyasharma"), "https://instagram.com/priyasharma");
    });
  });

  describe("Invalid & Edge-case Handles", () => {
    it("sanitizes handle with leading @ when falling back", () => {
      assert.strictEqual(normalizeUrl("invalid", "@priyasharma"), "https://instagram.com/priyasharma");
    });

    it("sanitizes handle with hostile characters when falling back", () => {
      assert.strictEqual(normalizeUrl("invalid", "@bad<script>handle!"), "https://instagram.com/badscripthandle");
    });

    it("falls back to base Instagram domain if both URL and handle are invalid/empty", () => {
      assert.strictEqual(normalizeUrl("invalid", ""), "https://instagram.com");
      assert.strictEqual(normalizeUrl("invalid", "   "), "https://instagram.com");
      assert.strictEqual(normalizeUrl("invalid", "@@@###"), "https://instagram.com");
    });
  });
});
