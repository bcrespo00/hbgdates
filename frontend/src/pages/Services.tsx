import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonInput,
  IonModal,
  IonPage,
  IonRow,
  IonTitle,
  IonToolbar,
} from "@ionic/react";
import { useEffect, useState } from "react";
import { CreateService, Service } from "../models/Service";
import {
  createServices,
  editServices,
  getServices,
} from "../services/serviceServices";

export default function Services() {
  const [services, setServices] = useState<Service[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [editingService, setEditingService] = useState<Service | null>(null);
  const [form, setForm] = useState<CreateService>({
    name: "",
    description: "",
    default_duration: 0,
    default_price: 0.0,
  });

  const [errors, setErrors] = useState({
    name: "",
    description: "",
    default_duration: "",
    default_price: "",
  });

  useEffect(() => {
    handleGetServices();
  }, []);

  const resetForm = () => {
    setForm({
      name: "",
      description: "",
      default_duration: 0,
      default_price: 0.0,
    });

    setErrors({
      name: "",
      description: "",
      default_duration: "",
      default_price: "",
    });

    setEditingService(null);
  };

  const handleGetServices = async () => {
    const data = await getServices();
    setServices(data);
  };

  const handleAdd = () => {
    setEditingService(null);
    setIsAddModalOpen(true);
  };

  const handleEdit = (service: Service) => {
    setEditingService(service);

    setForm({
      name: service.name,
      description: service.description,
      default_duration: service.default_duration,
      default_price: service.default_price,
    });

    setIsAddModalOpen(true);
  };

  const handleSave = async () => {
    setSubmitted(true);

    const newErrors = {
      name: !form.name.trim() ? "El nombre es obligatorio" : "",
      description: "",
      default_duration:
        form.default_duration < 0 || form.default_duration % 15 !== 0
          ? "La duración debe ser un múltiplo de 15"
          : "",
      default_price:
        form.default_price < 0 ? "El precio no puede ser negativo" : "",
    };

    setErrors(newErrors);

    if (Object.values(newErrors).some((error) => error !== "")) {
      return;
    }
    try {
      if (editingService) {
        await editServices({
          id: editingService.id,
          ...form,
        });
      } else {
        await createServices(form);
      }

      setIsAddModalOpen(false);
      handleGetServices();
      resetForm();
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Servicios</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonGrid>
          <IonRow>
            <IonCol className="ion-text-end">
              <IonButton onClick={handleAdd}>Añadir</IonButton>

              <IonButton fill="outline">Eliminar</IonButton>
            </IonCol>
          </IonRow>

          {services.map((service) => (
            <IonRow key={service.id}>
              <IonCol>
                <IonCard className="pointer" onClick={() => handleEdit(service)}>
                  <IonCardHeader color={"primary"}>
                    <IonCardTitle>
                      {service.name}
                    </IonCardTitle>
                  </IonCardHeader>
                  <IonCardContent>
                    <IonGrid>
                      <IonRow>
                        <IonCol size="3">Descripción:</IonCol>
                        <IonCol size="6">{service.description}</IonCol>
                      </IonRow>
                      <IonRow>
                        <IonCol size="3">Precio:</IonCol>
                        <IonCol size="3">{service.default_price}€</IonCol>
                        <IonCol size="3">Duración:</IonCol>
                        <IonCol size="3">
                          {service.default_duration} minutos
                        </IonCol>
                      </IonRow>
                    </IonGrid>
                  </IonCardContent>
                </IonCard>
              </IonCol>
            </IonRow>
          ))}
        </IonGrid>
      </IonContent>

      <IonModal
        className="add-service-modal modal-border"
        isOpen={isAddModalOpen}
        onDidDismiss={() => setIsAddModalOpen(false)}
      >
        <IonToolbar color="primary">
          <IonTitle>Añadir/Editar servicio</IonTitle>
        </IonToolbar>
        <div>
          <div className="ion-margin">
            <IonInput
              className={`app-input ${
                errors.name || (errors.name && submitted)
                  ? "ion-invalid ion-touched"
                  : ""
              }`}
              label="Nombre"
              labelPlacement="floating"
              fill="outline"
              placeholder="Nombre del servicio"
              value={form.name}
              errorText={errors.name}
              onIonInput={(e) => {
                const value = e.detail.value;
                setForm({ ...form, name: value ?? "" });

                setErrors({
                  ...errors,
                  name: !value?.trim() ? "El nombre no puede estar vacio" : "",
                });
              }}
            />
          </div>
          <div className="ion-margin">
            <IonInput
              className="app-input"
              label="Descripción"
              labelPlacement="floating"
              fill="outline"
              placeholder="Descripción del servicio"
              value={form.description}
              onIonInput={(e) =>
                setForm({ ...form, description: e.detail.value ?? "" })
              }
            />
          </div>

          <div className="ion-margin">
            <IonInput
              className={`app-input ${
                errors.default_duration ||
                (errors.default_duration && submitted)
                  ? "ion-invalid ion-touched"
                  : ""
              }`}
              label="Duración (minutos)"
              labelPlacement="floating"
              fill="outline"
              type="number"
              placeholder="Duración en minutos"
              min="0"
              step="15"
              value={form.default_duration}
              errorText={errors.default_duration}
              onIonInput={(e) => {
                const value = Number(e.detail.value);
                setForm({
                  ...form,
                  default_duration: value,
                });

                setErrors({
                  ...errors,
                  default_duration:
                    value < 0 || value % 15 !== 0
                      ? "La duración debe ser un múltiplo de 15 minutos"
                      : "",
                });
              }}
            />
          </div>
          <div className="ion-margin">
            <IonInput
              className={`app-input ${
                errors.default_price || (errors.default_price && submitted)
                  ? "ion-invalid ion-touched"
                  : ""
              }`}
              label="Precio"
              fill="outline"
              labelPlacement="floating"
              type="number"
              placeholder="Precio del servicio"
              min="0,00"
              value={form.default_price}
              errorText={errors.default_price}
              onIonInput={(e) => {
                const value = Number(e.detail.value);

                setForm({
                  ...form,
                  default_price: value,
                });

                setErrors({
                  ...errors,
                  default_price:
                    value < 0 ? "El precio no puede ser negativo" : "",
                });
              }}
            >
              <span slot="end">€</span>
            </IonInput>
          </div>

          <IonRow>
            <IonCol className="ion-text-end">
              <IonButton onClick={handleSave}>Guardar</IonButton>

              <IonButton
                fill="outline"
                onClick={() => setIsAddModalOpen(false)}
              >
                Cancelar
              </IonButton>
            </IonCol>
          </IonRow>
        </div>
      </IonModal>
    </IonPage>
  );
}
