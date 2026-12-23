describe("Calendario",()=>{
  for(const width of [375,1280]) it("abre y guarda una reserva desde la agenda a "+width+"px",()=>{
    const day=new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Madrid"});
    const start=day+"T10:00:00Z";
    const time=new Date(start).toLocaleTimeString("es-ES",{timeZone:"Europe/Madrid",hour:"2-digit",minute:"2-digit"});
    cy.viewport(width,850);
    cy.intercept("GET","**/api/me/",{id:1,name:"Ana",photo:null});
    cy.intercept("GET","**/api/calendar/",{settings:{},version:1,hours:[],exceptions:[],requests:[]});
    cy.intercept("GET","**/api/calendar/agenda/*",{[day]:[start]});
    cy.intercept("GET","**/api/customers/",[{id:1,name:"Ana",surname:"Gil"}]);
    cy.intercept("GET","**/api/places/",[]);
    cy.intercept("GET","**/api/services/*",[{id:2,name:"Novia",default_price:"120.00",default_duration:60,default_deposit:"20.00"}]);
    const rows:object[]=[];
    cy.intercept("GET","**/api/reservations/",req=>{req.reply(rows);});
    cy.intercept("POST","**/api/reservations/",req=>{
      const saved={...req.body,id:3,customer_name:"Ana Gil",total:120,deposit_amount:20};
      saved.participants[0].customer_name="Ana Gil";
      rows.push(saved);
      req.reply(saved);
    }).as("saveAgenda");
    cy.visit(width===375?"/agenda":"/calendar/agenda",{onBeforeLoad:w=>w.localStorage.setItem("access_token","demo")});
    cy.get(".agenda-sheet .calendar-day").should("have.length.at.least",28);
    cy.get(".agenda-sheet .calendar-cell").should(days=>{
      const cells=Array.from(days).slice(0,7).map(d=>d.getBoundingClientRect());
      expect(cells[0].left).to.be.at.least(0);
      expect(cells[6].right).to.be.at.most(width);
      expect(cells[6].top).to.equal(cells[0].top);
      expect(cells[0].height).to.be.at.least(42);
    });
    cy.get("input[type=date]").should("not.exist");
    cy.contains("ion-button",time).click();
    cy.contains("ion-modal ion-title","Nueva reserva").should("be.visible");
    cy.location("pathname").should("eq","/calendar/agenda");
    for(const [index,label] of [[0,"Ana Gil"],[2,"Novia"]] as const){
      cy.get("ion-modal ion-select").eq(index).click();
      cy.contains("ion-popover ion-item",label).click();
    }
    cy.contains("ion-modal ion-button","Guardar").click();
    cy.wait("@saveAgenda").its("request.body.participants.0.appointments.0.appointment_date")
      .then(value=>expect(Date.parse(String(value))).to.equal(Date.parse(start)));
    cy.get("ion-modal").should("not.exist");
    cy.contains("ion-card ion-item","Ana Gil").click();
    cy.contains("ion-modal ion-title","Reserva #3").should("exist");
    cy.location("pathname").should("eq","/calendar/agenda");
  });
  it("solicita una cita pública sin registro",()=>{
    const day=new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Madrid"});
    cy.intercept("GET","**/api/public/availability/",{services:[{id:2,name:"Novia",duration:60,price:80}],
      studios:[{id:1,name:"Central",city:"Madrid"}],notice:48,minimum:24});
    cy.intercept("POST","**/api/public/availability/",{[day]:[day+"T10:00:00Z"]});
    cy.intercept("POST","**/api/public/requests/",{statusCode:201,body:{pending:true}}).as("request");
    cy.visit("/reservar");
    cy.get("ion-card").should("have.length",3);
    cy.get("ion-select").eq(1).should("have.prop","disabled",true);
    cy.get("input[type=date]").should("not.exist");
    cy.get('ion-button[aria-label="Siguiente"]').should("have.prop","disabled",true);
    cy.contains("ion-card","Datos y solicitud").find("ion-input input").should("be.disabled");
    cy.contains("ion-button","Solicitar reserva").should("have.prop","disabled",true);
    cy.get("ion-select").first().click();
    cy.contains("ion-popover ion-item","Novia").click();
    cy.get("ion-popover:visible").shadow().find("ion-backdrop").click(5,5,{force:true});
    cy.get("ion-select").eq(1).click();
    cy.contains("ion-popover ion-item","Central").click();
    cy.get("ion-popover").should("not.exist");
    cy.get("input[type=date]").should("not.exist");
    cy.get('ion-button[aria-label="'+day+'"]').click();
    cy.contains("ion-button"," – ").click();
    cy.contains("ion-card","Datos y solicitud").find("ion-input input").eq(4).should("be.disabled");
    ["Ana","Gil","611222333","ana@example.org"].forEach((value,i)=>{
      cy.contains("ion-card","Datos y solicitud").find("ion-input input").eq(i).click().type(value);
    });
    cy.contains("ion-button","Solicitar reserva").click();
    cy.wait("@request").its("request.body.studio").should("eq",1);
    cy.contains("Solicitud recibida").should("exist");
  });
  it("abre agenda y horarios desde el menú",()=>{
    cy.viewport(1280,850);
    cy.intercept("GET","**/api/me/",{id:1,name:"Ana",photo:null});
    cy.intercept("GET","**/api/calendar/",{settings:{},version:1,hours:[],exceptions:[],requests:[
      {id:42,people:[{name:"Eva",surname:"Gil",guest:1}],slots:[{guest:1,start:"2030-01-01T10:00:00Z",duration:60,service:"Novia"}],
        phone:"611222333",email:"eva@example.org",studio:"Central",location:null,note:"",before:0,after:0}
    ]});
    cy.intercept("POST","**/api/calendar/",{body:{id:42}}).as("accept");
    cy.intercept("GET","**/api/calendar/agenda/*",{});
    cy.intercept("GET","**/api/customers/",[]);
    cy.intercept("GET","**/api/reservations/",[]);
    cy.visit("/appointments",{onBeforeLoad:w=>w.localStorage.setItem("access_token","demo")});
    cy.contains("ion-menu ion-item","Calendario").click();
    cy.contains("ion-menu ion-item","Agenda").click();
    cy.get(".agenda-sheet").should("exist");
    cy.get("ion-segment-button:visible").should("not.exist");
    cy.contains('ion-accordion ion-item[slot=header]',"Eva Gil").click();
    cy.get("ion-accordion ion-select").then(el=>el[0].scrollIntoView({block:"center"}));
    cy.get("ion-accordion ion-select").click();
    cy.contains("ion-popover ion-item","Crear nueva ficha").click();
    cy.contains("ion-button","Confirmar reserva").click();
    cy.wait("@accept").its("request.body.customers").should("deep.equal",[0]);
    cy.contains("ion-menu ion-item","Horario semanal").click();
    cy.contains("ion-button","Añadir tramo").click();
    cy.get('ion-input input[type=time]').should("have.length",2);
  });
});
