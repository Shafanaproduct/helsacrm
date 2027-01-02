import { describe, expect, it } from "vitest";
import { detectKbImageMime } from "@/lib/kb/image-utils";

describe("knowledge-base image utilities", () => {
  it("recognizes PNG and JPEG signatures", () => {
    expect(
      detectKbImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe("image/png");
    expect(detectKbImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  });

  it("rejects unsupported or truncated image data", () => {
    expect(detectKbImageMime(new Uint8Array([0x89, 0x50, 0x4e]))).toBeNull();
    expect(detectKbImageMime(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull();
  });
});
