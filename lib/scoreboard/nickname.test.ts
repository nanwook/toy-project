import { expect, test } from "vitest";

import { checkNickname, NICKNAME_MAX } from "./nickname";

test("별명의 앞뒤 공백은 지우고 가운데 공백은 남긴다", () => {
  expect(checkNickname("  출근길 드러머  ")).toEqual({ ok: true, name: "출근길 드러머" });
});

test("공백뿐이거나 비어 있으면 거절한다", () => {
  expect(checkNickname("")).toEqual({ ok: false, reason: "empty" });
  expect(checkNickname("   ")).toEqual({ ok: false, reason: "empty" });
});

test("12자까지는 받고 13자부터는 현재 글자 수와 함께 거절한다", () => {
  expect(NICKNAME_MAX).toBe(12);
  expect(checkNickname("가나다라마바사아자차카타")).toEqual({ ok: true, name: "가나다라마바사아자차카타" });
  expect(checkNickname("가나다라마바사아자차카타파")).toEqual({ ok: false, reason: "tooLong", length: 13 });
});

test("이모지 한 글자는 1자로 센다", () => {
  expect(checkNickname("🎻".repeat(12))).toEqual({ ok: true, name: "🎻".repeat(12) });
  expect(checkNickname("🎻".repeat(13))).toEqual({ ok: false, reason: "tooLong", length: 13 });
});

test("글자 수는 공백을 지운 뒤의 별명 기준이다", () => {
  expect(checkNickname(`  ${"가".repeat(12)}  `)).toEqual({ ok: true, name: "가".repeat(12) });
});
