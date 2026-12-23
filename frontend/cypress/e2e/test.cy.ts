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
  it("consulta los detalles sin salir del resumen",()=>{
    cy.viewport(1280,850);
    cy.intercept("GET","**/api/dashboard/summary/",{day:"2026-03-10",today:2,finished:1,pending:3,
      completed:10,customers:7,occupancy:{minutes:60,capacity:120,percent:50},net:100,result:85,
      materials:{income:5,expense:20},upcoming:[],popular:[{name:"Novia",total:4}]});
    cy.intercept("GET","**/api/dashboard/finances/*",{
      totals:{deposits:0,payments:100,refunds:0,net:100},materials:{income:5,expense:20},
      distribution:{personal:0,home:0,fund:0,release:0},balances:{services:[],due:0,deposit_due:0,credit:0,forecast:0,provisional:0},
      trend:[{month:"2026-02",net:0},{month:"2026-03",net:100}],methods:[],recent:[],page:1,pages:1,count:0,
    });
    cy.intercept("GET","**/api/calendar/",{requests:[],hours:[],exceptions:[],settings:{},version:1});
    cy.intercept("GET","**/api/calendar/agenda/*",{});
    cy.intercept("GET","**/api/customers/",[]);
    const day=new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Madrid"});
    cy.intercept("GET","**/api/reservations/",[{id:1,participants:[{customer_name:"Eva Gil",appointments:[
      {appointment_date:day+"T10:00:00Z",estimated_duration:60,status:"COMPLETED",service_name:"Novia"},
      {appointment_date:day+"T12:00:00Z",estimated_duration:60,status:"CONFIRMED",service_name:"Fiesta"},
    ]}]}]);
    cy.visit("/dashboard/summary",{onBeforeLoad:w=>w.localStorage.setItem("access_token","demo")});
    cy.contains("ion-card","Solicitudes pendientes").should("contain","3");
    cy.contains("ion-card","Ocupación").should("contain","50 %");
    cy.contains("ion-card","Resultado del mes").should("contain","85");
    for(const [label,content] of [["Citas de hoy","Fiesta"],["Completadas hoy","Novia"],
      ["Solicitudes pendientes","Solicitudes pendientes · 0"],["Resultado del mes","Cobrado neto"],
      ["Abrir agenda","Nueva reserva"],["Horario semanal","Añadir tramo"],["Ver finanzas","Cobrado neto"]]){
      cy.contains("ion-card[button], ion-button, ion-card-subtitle",label).click();
      cy.contains("ion-modal",content).should("exist");
      if(label==="Completadas hoy") cy.get("ion-modal").should("not.contain","Fiesta");
      cy.location("pathname").should("eq","/dashboard/summary");
      cy.contains("ion-modal ion-button","Cerrar").click();
      cy.get("ion-modal").should("not.exist");
    }
  });
  it("edita el perfil desde la cabecera y refresca el nombre y la foto", () => {
    cy.viewport(1280,850);
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
    cy.intercept("GET","**/api/reservations/",[]);
    cy.intercept("GET","**/api/me/",{id:1,name:"Ana Gil",first_name:"Ana",last_name:"Gil",photo:null});
    cy.intercept("PATCH","**/api/me/",{id:1,name:"Eva Gil",first_name:"Eva",last_name:"Gil",photo:"data:image/png;base64,"+png}).as("profile");
    cy.visit("/appointments",{onBeforeLoad:win=>win.localStorage.setItem("access_token","demo")});
    cy.get(".hbg-account:visible").click();
    cy.contains("ion-popover ion-item","Mi perfil").click();
    cy.get("ion-modal ion-input input").first().should("have.value","Ana").clear().type("Eva");
    cy.get("ion-modal input[type=file]").selectFile({contents:Cypress.Buffer.from(png,"base64"),fileName:"foto.png",mimeType:"image/png"},{force:true});
    cy.contains("ion-modal ion-button","Quitar foto").should("be.visible");
    cy.contains("ion-modal ion-button","Guardar").click();
    cy.wait("@profile").its("request.headers.content-type").should("include","multipart/form-data");
    cy.get(".hbg-account:visible").should("contain","Eva Gil").find("ion-avatar").should("exist");
  });
  it("abre Finanzas desde el panel y consulta el neto del mes", () => {
    cy.viewport(1280, 850);
    cy.intercept("GET", "**/api/reservations/", []);
    cy.intercept("GET", "**/api/dashboard/finances/*", {
      totals: {deposits:30, payments:90, refunds:10, net:110},
      page:1,pages:1,count:1,materials:{income:0,expense:0},
      distribution:{personal:20,home:30,fund:40,release:10},
      balances:{services:[],due:50,deposit_due:0,credit:0,forecast:80,provisional:0},
      trend:[{month:"2026-02",net:0},{month:"2026-03",net:110}],
      methods:[{method:"Bizum", net:110}],
      recent:[{id:1, customer:"Ana Gil", date:"2026-03-10", reservation:5, method:"Bizum", kind:"Señal", amount:30}],
    });
    cy.visit("/appointments", { onBeforeLoad: win => win.localStorage.setItem("access_token", "demo") });
    cy.contains("ion-menu ion-item", "Panel de control").click();
    cy.contains("ion-menu ion-item", "Finanzas").click();
    cy.location("pathname").should("eq", "/dashboard/finances");
    assertSelected("Finanzas");
    cy.contains("ion-card","Cobrado neto").should("contain","110");
    cy.contains("ion-card","Cuenta personal").should("contain","20");
    cy.contains("ion-item","Variación del disponible").should("contain","30");
    cy.contains("ion-item","Reserva #5").then(el=>el[0].scrollIntoView({block:"center"}));
    cy.contains("ion-item","Reserva #5").should("be.visible");
    cy.intercept("POST","**/api/dashboard/finances/materials/",{statusCode:201,body:{}}).as("material");
    cy.contains("ion-segment-button","Materiales").click();
    cy.contains("ion-button","Añadir movimiento").click();
    cy.get("ion-modal ion-input input").first().type("Brochas");
    cy.get("ion-modal ion-input input").eq(1).type("12,50");
    cy.contains("ion-modal ion-button","Guardar gasto").click();
    cy.wait("@material").its("request.body").should("include",{amount:"12.50",kind:"EXPENSE",reason:"RESTOCK"});
    cy.intercept("GET","**/api/dashboard/finances/distributions/*",{
      page:1,pages:1,result:100,business:50,fund:40,available:10,home:30,personal:20,history:[],
    });
    cy.intercept("POST","**/api/dashboard/finances/distributions/",{statusCode:201,body:{}}).as("share");
    cy.contains("ion-segment-button","Reparto").click();
    cy.contains("ion-button","Registrar reparto").click();
    cy.get("ion-modal ion-input input").type("11");
    cy.contains("ion-modal ion-button","Guardar reparto").click();
    cy.contains("ion-modal","saldo disponible").should("exist");
    cy.get("ion-modal ion-input input").clear().type("10");
    cy.contains("ion-modal ion-button","Guardar reparto").click();
    cy.wait("@share").its("request.body").should("include",{amount:"10",destination:"PERSONAL"});
  });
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
    cy.contains("ion-popover ion-item", "Seca").click();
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
    cy.contains("ion-popover ion-item", "Hotel o alojamiento").click();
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
      cy.contains("ion-popover ion-item", label).click();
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
    cy.contains("ion-modal ion-item", "Total ·").should("contain", "120");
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

it("limita el importe, bloquea cobros saldados y ofrece devolver un saldo a favor", () => {
  const row = { id:8, customer_name:"Ana", status:"CONFIRMED", total:100, deposit_amount:30,
    participants:[{customer_name:"Ana", appointments:[{id:2, service_name:"Novia", status:"CONFIRMED",
      appointment_date:new Date(2039,0,3,9).toISOString(), estimated_duration:60, price:100}]}],
    payments:{paid:70, due:30, deposit_due:0, state:"PARTIAL", retained:0, credit:0} };
  cy.intercept("GET","**/api/reservations/",[row]);
  cy.intercept("GET","**/api/reservations/8/payments/", req => req.reply({reservation:row, history:[]}));
  cy.visit("/appointments", { onBeforeLoad: win => win.localStorage.setItem("access_token","demo") });
  cy.contains("ion-button","Gestionar pagos").click();
  cy.get("ion-modal ion-input input").type("30,01");
  cy.contains("ion-modal ion-button","Registrar cobro").should("have.prop","disabled",true);
  cy.contains("ion-modal","supera el saldo pendiente");
  cy.contains("ion-modal ion-button","Cerrar").click().then(() => {
    row.payments = {...row.payments, paid:100, due:0, state:"PAID"};
  });
  cy.get("ion-modal").should("not.exist");
  cy.contains("ion-button","Gestionar pagos").click();
  cy.contains("ion-modal","No hay saldo pendiente");
  cy.get("ion-modal ion-input").should("not.exist");
  cy.contains("ion-modal ion-button","Cerrar").click().then(() => {
    row.total = 90;
    row.payments = {...row.payments, credit:10, state:"CREDIT"};
  });
  cy.get("ion-modal").should("not.exist");
  cy.contains("ion-button","Gestionar pagos").click();
  cy.contains("ion-modal ion-button","Usar 10").click();
  cy.get("ion-modal ion-input input").should("have.value","10,00");
  cy.contains("ion-modal ion-button","Registrar devolución").should("exist");
});

it("mantiene la señal al cancelar y solo registra una devolución manual", () => {
  cy.viewport(375, 850);
  const slot = { id:1, appointment_date:new Date(2039,0,3,9).toISOString(),
    service:1, service_name:"Novia", price:100, status:"CONFIRMED", estimated_duration:60 };
  const row = { id:7, customer:1, customer_name:"Ana", status:"CONFIRMED", deposit_amount:30, total:100,
    participants:[{customer:1, customer_name:"Ana", appointments:[slot]}],
    payments:{state:"DEPOSIT_DUE", paid:0, due:100, credit:0, retained:0, deposit_due:30} };
  const history: object[] = [];
  cy.intercept("GET", "**/api/reservations/", [row]);
  cy.intercept("GET", "**/api/reservations/7/payments/", req => req.reply({reservation:row, history}));
  cy.intercept("POST", "**/api/reservations/7/payments/", req => {
    history.unshift({...req.body, id:history.length+1, amount:Number(req.body.amount)});
    row.payments = history.length === 1 ?
      {...row.payments, paid:30, due:70, deposit_due:0, state:"PARTIAL"} :
      {...row.payments, paid:20, retained:20};
    req.reply({reservation:row, history});
  }).as("movement");
  cy.intercept("PUT", "**/api/reservations/7/", req => {
    row.status = slot.status = "CANCELLED";
    row.total = 0;
    row.payments = {...row.payments, due:0, retained:30, state:"RETAINED"};
    req.reply(row);
  });
  cy.visit("/appointments", { onBeforeLoad: win => win.localStorage.setItem("access_token", "demo") });
  cy.contains("ion-badge","Señal pendiente").should("be.visible");
  cy.contains("ion-button","Gestionar pagos").click();
  cy.get("ion-modal ion-input input").type("30");
  cy.contains("ion-modal ion-button","Registrar señal").click();
  cy.wait("@movement").its("request.body.kind").should("eq","DEPOSIT");
  cy.get("ion-modal").should("not.exist");
  cy.contains("ion-card ion-button","Cancelar").click();
  cy.contains("ion-alert button","Continuar").click();
  cy.contains("ion-card ion-badge","Señal retenida").should("contain","30");
  cy.get("@movement.all").should("have.length",1);
  cy.contains("ion-button","Gestionar pagos").click();
  cy.get("ion-modal ion-input input").type("10");
  cy.contains("ion-modal ion-button","Registrar devolución").click();
  cy.wait("@movement").its("request.body.kind").should("eq","REFUND");
  cy.get("ion-modal").should("not.exist");
  cy.contains("ion-card ion-badge","Señal retenida").should("contain","20");
});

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
  cy.get("@group").parent().should("have.class", "accordion-expanded");
  for (const service of ["Servicio 1", "Servicio 2"]) {
    cy.contains("ion-card", service).then(card => card[0].scrollIntoView({block:"center"}));
    cy.contains("ion-card", service).should("be.visible");
  }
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
