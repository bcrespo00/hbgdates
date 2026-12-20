describe("Navegación HBGDates", () => {
  it("muestra la sección activa y permite volver al login", () => {
    cy.viewport(1280, 800);
    cy.intercept("POST", "**/api/token/", { access: "demo", refresh: "demo" });
    cy.intercept("GET", "**/api/services/*", []);
    cy.intercept("GET", "**/api/places/*", []);
    cy.visit("/login");
    cy.get("#username").type("demo");
    cy.get("#password").type("demo");
    cy.contains("button", "Entrar").click();
    cy.contains("h1", "Mis citas").should("be.visible");
    cy.contains("a", "Servicios").click();
    cy.contains("a", "Servicios").should("have.attr", "aria-current", "page");
    cy.contains("h1", "Servicios").should("be.visible");
    cy.contains("a", "Ubicaciones").click();
    cy.contains("h1", "Ubicaciones").should("be.visible");
    cy.contains("button", "Cerrar sesión").click();
    cy.location("pathname").should("eq", "/login");
  });
});
