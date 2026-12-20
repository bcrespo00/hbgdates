export type CreateService = {
  name: string;
  description: string | null;
  default_duration: number | null;
  default_price: string | null;
  default_deposit: string;
  is_active: boolean;
};

export type Service = CreateService & {
  id: number;
  is_deleted: boolean;
};
