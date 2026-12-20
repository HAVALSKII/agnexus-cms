describe("Admin test environment", () => {
  it("should run Vitest in jsdom", () => {
    expect(typeof window).toBe("object");
    expect(typeof document).toBe("object");
  });
});
