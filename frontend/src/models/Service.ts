export type Service = {
  id: number;
  name: string;
  description: string;
  default_duration: number;
  default_price: number;
};

export type CreateService = {
  name: string;
  description: string;
  default_duration: number;
  default_price: number;
};
