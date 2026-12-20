describe("Navegación HBGDates", () => {
  it("permite recorrer el panel, crear un servicio y volver al login", () => {
    cy.viewport(1280, 800);
    cy.intercept("POST", "**/api/token/", { access: "demo", refresh: "demo" }).as("login");
    cy.intercept("GET", "**/api/services/*", []);
    cy.intercept("POST", "**/api/services/", { id: 1 }).as("save");
    cy.intercept("GET", "**/api/places/*", []);
    cy.intercept("GET", "**/api/customers/*", []);
    cy.visit("/login");
    cy.get("#username input").type("demo");
    cy.get("#password input").type("demo");
    cy.contains("ion-button", "Entrar").click();
    cy.wait("@login").its("request.body").should("deep.equal", { username: "demo", password: "demo" });
    cy.contains(".hbg-heading", "Mis citas").should("be.visible");
    cy.contains("ion-item", "Servicios").click();
    cy.contains("ion-item", "Servicios").should("have.attr", "aria-current", "page");
    cy.contains("ion-button", "Añadir servicio").click();
    cy.get("ion-modal ion-input input").first().type("Prueba");
    cy.contains("ion-modal ion-button", "Guardar").click();
    cy.wait("@save").its("request.body").should("include", { name: "Prueba", is_active: true });
    cy.contains("ion-item", "Clientas").click();
    cy.contains("ion-button", "Añadir clienta").click();
    cy.get("ion-modal ion-select").should("have.length", 2);
    cy.get("ion-modal ion-select").last().click();
    cy.contains("ion-alert button", "Seca").click();
    cy.contains("ion-alert button", "Aceptar").click();
    cy.get("ion-modal ion-select").last().should("have.prop", "value", "DRY");
    cy.contains("ion-modal ion-button", "Cancelar").click();
    cy.contains("ion-item", "Ubicaciones").click();
    cy.contains(".hbg-heading", "Ubicaciones").should("be.visible");
    cy.contains("ion-item", "Cerrar sesión").click();
    cy.location("pathname").should("eq", "/login");
  });
  it("filtra y busca ubicaciones en móvil", () => {
    cy.viewport(375, 812);
    cy.intercept("GET", "**/api/places/*", [
      { id: 1, name: "Casa familiar", address: "Mayor 1", city: "Ávila", province: "Ávila", kind: "HOME" },
      { id: 2, name: "Hotel Centro", address: "Mayor 2", city: "Madrid", province: "Madrid", kind: "HOTEL" },
    ]);
    cy.visit("/locations", { onBeforeLoad: win => win.localStorage.setItem("access_token", "demo") });
    cy.contains("ion-card-title", "Casa familiar").should("be.visible");
    cy.get("ion-searchbar input").type("avila");
    cy.contains("ion-card-title", "Hotel Centro").should("not.exist");
    cy.get("ion-select").click();
    cy.contains("ion-alert button", "Hotel o alojamiento").click();
    cy.contains("ion-alert button", "Aceptar").click();
    cy.contains("No hay coincidencias.").should("be.visible");
    cy.contains("ion-segment-button", "Archivadas").click();
    cy.contains("ion-button", "Añadir ubicación").should("not.exist");
  });
});
