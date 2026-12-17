import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import Home from "@/app/page";

test("홈 화면은 게임 소개 제목과 시작하기 버튼을 보여준다", () => {
  render(<Home />);

  expect(
    screen.getByRole("heading", { level: 1, name: /캐논을 연주하세요/ })
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "시작하기" })).toBeInTheDocument();
});
