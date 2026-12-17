import { expect, test } from "@playwright/test";

test("홈 화면이 열리고 게임 소개 제목이 보인다", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("캐논 원버튼");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "캐논을 연주하세요"
  );
});
