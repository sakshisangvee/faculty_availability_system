import { render, screen } from "@testing-library/react";
import App from "./App";

test("renders the login page", () => {
  render(<App />);
  expect(screen.getByText(/faculty availability system/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /login/i })).toBeInTheDocument();
});
