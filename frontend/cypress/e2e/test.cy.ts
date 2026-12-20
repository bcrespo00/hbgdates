beforeEach(() => {
  cy.intercept("GET", "**/api/me/", { id:1, name:"Ana Gil", photo:null });
  cy.intercept("POST", "**/api/logout/", {statusCode:204}).as("logout");
});

function assertSelected(label: string) {
  cy.get('ion-menu ion-item[aria-current="page"]').should("have.length", 1).and("contain", label);
  cy.get("ion-menu ion-item").should(items => {
    const active = [...items].filter(item => getComputedStyle(item).getPropertyValue("--background").trim() === "#f6edf1");
    expect(active).to.have.length(1);
    expect(active[0].textContent).to.contain(label);
  });
}

describe("Navegación HBGDates", () => {
  it("permite recorrer el panel, crear un servicio y volver al login", () => {
    cy.viewport(1280, 800);
    cy.intercept("POST", "**/api/token/", { access: "demo", refresh: "demo" }).as("login");
    cy.intercept("GET", "**/api/reservations/", []);
    cy.intercept("GET", "**/api/services/*", []);
    cy.intercept("POST", "**/api/services/", { id: 1 }).as("save");
    cy.intercept("GET", "**/api/places/*", []);
    cy.intercept("GET", "**/api/customers/*", []);
    cy.visit("/login");
    cy.get("#username input").type("demo");
    cy.get("#password input").type("demo");
    cy.contains("ion-button", "Entrar").click();
    cy.wait("@login").its("request.body").should("deep.equal", { username: "demo", password: "demo" });
    cy.contains(".hbg-header .hbg-heading", "Mis citas").should("be.visible");
    cy.contains(".hbg-header .hbg-account", "Ana Gil").should("be.visible");
    cy.contains("ion-item", "Servicios").click();
    assertSelected("Servicios");
    cy.contains("ion-button", "Añadir servicio").click();
    cy.get("ion-modal ion-input input").first().type("Prueba");
    cy.contains("ion-modal ion-button", "Guardar").click();
    cy.wait("@save").its("request.body").should("include", { name: "Prueba", is_active: true });
    cy.contains("ion-item", "Clientas").click();
    assertSelected("Clientas");
    cy.contains("ion-button", "Añadir clienta").click();
    cy.get("ion-modal ion-select").should("have.length", 2);
    cy.get("ion-modal ion-select").last().click();
    cy.contains("ion-alert button", "Seca").click();
    cy.contains("ion-alert button", "Aceptar").click();
    cy.get("ion-modal ion-select").last().should("have.prop", "value", "DRY");
    cy.contains("ion-modal ion-button", "Cancelar").click();
    cy.contains("ion-item", "Ubicaciones").click();
    assertSelected("Ubicaciones");
    cy.contains(".hbg-heading", "Ubicaciones").should("be.visible");
    cy.get(".hbg-account:visible").click();
    cy.contains("ion-popover ion-item", "Cerrar sesión").click();
    cy.contains("ion-alert button", "En este dispositivo").click();
    cy.wait("@logout").its("request.body.all").should("equal", false);
    cy.location("pathname").should("eq", "/login");
  });
  it("filtra y busca ubicaciones en móvil", () => {
    cy.viewport(375, 812);
    cy.intercept("GET", "**/api/places/*", [
      { id: 1, name: "Casa familiar", address: "Mayor 1", city: "Ávila", province: "Ávila", kind: "HOME" },
      { id: 2, name: "Hotel Centro", address: "Mayor 2", city: "Madrid", province: "Madrid", kind: "HOTEL" },
    ]);
    cy.visit("/locations", { onBeforeLoad: win => win.localStorage.setItem("access_token", "demo") });
    cy.contains(".hbg-header .hbg-heading", "Ubicaciones").should("be.visible");
    cy.contains(".hbg-header .hbg-account", "Ana Gil").should("be.visible");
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

for (const width of [375, 1280]) {
  it(`crea una reserva y permite aceptar el aviso de solapamiento a ${width}px`, () => {
    cy.viewport(width, 900);
    cy.intercept("GET", "**/api/reservations/", []);
    cy.intercept("GET", "**/api/customers/", [{ id: 1, name: "Ana", surname: "Gil" }]);
    cy.intercept("GET", "**/api/places/", []);
    cy.intercept("GET", "**/api/services/*", [
      { id: 2, name: "Novia", default_price: "120.00", default_duration: 60, default_deposit: "20.00" },
    ]);
    cy.intercept("POST", "**/api/reservations/", req => {
      if (!req.body.allow_overlap) req.reply({ statusCode:409, body:{overlap:"Hay otra cita."} });
      else req.reply({ ...req.body, id:3, customer_name:"Ana Gil", total:120, deposit_amount:20 });
    }).as("saveReservation");
    cy.visit("/appointments", { onBeforeLoad: win => win.localStorage.setItem("access_token", "demo") });
    cy.contains("ion-button", "Nueva reserva").click();
    cy.contains("ion-modal ion-button", "Nueva ubicación").click();
    cy.get("ion-modal").should("have.length", 2);
    cy.get("ion-modal").last().contains("ion-button", "Cancelar").click();
    cy.get("ion-modal").should("have.length", 1);
    for (const [index, label] of [[0,"Ana Gil"], [2,"Novia"]] as const) {
      cy.get("ion-modal ion-select").eq(index).click();
      cy.contains("ion-alert button", label).click();
      cy.contains("ion-alert button", "Aceptar").click();
    }
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 15);
    cy.get(".booking-date").click();
    cy.get("ion-modal ion-datetime").shadow().find('[part~="next-button"]').click();
    cy.get("ion-modal ion-datetime").shadow()
      .find(`[data-month="${next.getMonth()+1}"][data-day="15"]`).first().click();
    cy.get(".booking-date").should("contain", "15");
    cy.get("ion-modal ion-select").eq(4).click();
    cy.contains("ion-popover ion-item", "30").click();
    cy.contains("ion-modal ion-item", "Horario").should("contain", ":30");
    cy.contains("ion-modal ion-item", "Total provisional").should("contain", "120");
    cy.contains("ion-modal ion-button", "Guardar").click();
    cy.wait("@saveReservation").its("request.body.participants.0.appointments.0").then(slot => {
      expect(slot).to.include({ service:2, estimated_duration:60, price:120 });
      const date = new Date(slot.appointment_date);
      expect(date.toDateString()).to.equal(next.toDateString());
      expect(date.getMinutes()).to.equal(30);
    });
    cy.contains("ion-alert button", "Guardar igualmente").click();
    cy.wait("@saveReservation").its("request.body.allow_overlap").should("equal", true);
    cy.contains("ion-card", "Reserva #3").should("be.visible");
  });
}

it("agrupa las tarjetas por reserva y mantiene las citas individuales visibles", () => {
  cy.viewport(375, 850);
  const slot = (id: number) => ({
    id, appointment_date: new Date(2039, 0, 3, 9 + id).toISOString(),
    service_name: "Servicio " + id, price: 45, status: "PENDING", estimated_duration: 60,
  });
  const guest = (id: number) => ({ customer_name: "Clienta " + id, appointments: [slot(id)] });
  const row = { customer_name: "Ana", status: "PENDING", deposit_amount: 0 };
  cy.intercept("GET", "**/api/reservations/", [
    { ...row, id: 8, participants: [guest(1), guest(2)], total: 90 },
    { ...row, id: 9, participants: [guest(3)], total: 45 },
  ]);
  cy.visit("/appointments", { onBeforeLoad: win => win.localStorage.setItem("access_token", "demo") });
  cy.contains("ion-item", "Reserva #8").should("contain", "2 citas").as("group");
  cy.get("@group").should("contain", "10:00 – 12:00");
  cy.contains("ion-card", "Servicio 3").should("be.visible");
  cy.contains("ion-card", "Servicio 1").should("not.be.visible");
  cy.get("@group").then(header => header[0].scrollIntoView({block:"center"}));
  cy.get("@group").click();
  cy.contains("ion-card", "Servicio 1").should("be.visible");
  cy.contains("ion-card", "Servicio 2").should("be.visible");
  cy.get("@group").parent().should("have.class", "accordion-expanded");
  cy.contains("ion-button", "Confirmar grupo").then(button => button[0].scrollIntoView({block:"center"}));
  cy.contains("ion-button", "Confirmar grupo").should("be.visible");
  cy.get("@group").then(header => header[0].scrollIntoView({block:"center"}));
  cy.get("@group").click();
  cy.contains("ion-card", "Servicio 2").should("not.be.visible");
  cy.get("ion-searchbar input").type("Servicio 2");
  cy.get("@group").should("contain", "1 de 2 citas").and("contain", "10:00 – 12:00");
});

it("protege las rutas, recuerda la sesión y permite cambiar la contraseña y cerrar todas", () => {
  cy.viewport(1280, 900);
  cy.intercept("POST", "**/api/token/", { access:"demo", refresh:"renew" });
  cy.intercept("GET", "**/api/customers/*", []);
  cy.intercept("POST", "**/api/password/", { statusCode:204 }).as("changePassword");
  cy.visit("/customers");
  cy.location("pathname").should("eq", "/login");
  cy.get("#username input").type("demo");
  cy.get("#password input").type("demo");
  cy.get("ion-checkbox").click();
  cy.contains("ion-button", "Entrar").click();
  cy.location("pathname").should("eq", "/customers");
  cy.window().its("localStorage").invoke("getItem", "refresh_token").should("eq","renew");
  cy.reload();
  cy.get("ion-menu").should("not.contain", "Ana Gil").and("not.contain", "Cerrar sesión");
  cy.get(".hbg-account:visible").click();
  cy.contains("ion-popover ion-item", "Cambiar contraseña").click();
  cy.get("ion-modal input").eq(0).type("demo");
  cy.get("ion-modal input").eq(1).type("Nueva_Clave99");
  cy.get("ion-modal input").eq(2).type("Nueva_Clave99");
  cy.contains("ion-modal ion-button", "Guardar").click();
  cy.wait("@changePassword").its("request.body.current_password").should("eq","demo");
  cy.get(".hbg-account:visible").click();
  cy.contains("ion-popover ion-item", "Cerrar sesión").click();
  cy.contains("ion-alert button", "En todos los dispositivos").click();
  cy.wait("@logout").its("request.body.all").should("equal", true);
  cy.location("pathname").should("eq", "/login");
});
