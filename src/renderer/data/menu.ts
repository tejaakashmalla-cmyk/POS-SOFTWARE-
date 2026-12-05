export type MenuItem = {
  id: number;
  name: string;
  category: string;
  price: number;
};

export const menuItems: MenuItem[] = [
  // IDLY'S
  { id: 1, name: "Idly (2)", category: "Idly's", price: 30 },
  { id: 2, name: "Ghee Podi Idly (2)", category: "Idly's", price: 50 },
  { id: 3, name: "Sambar Idly (2)", category: "Idly's", price: 40 },
  { id: 4, name: "Avira Kudum (1)", category: "Idly's", price: 40 },
  { id: 5, name: "Ghee Podi Avira Kudum (1)", category: "Idly's", price: 50 },
  { id: 6, name: "Button Idli (10)", category: "Idly's", price: 40 },
  { id: 7, name: "Button Sambar Idli (10)", category: "Idly's", price: 50 },
  { id: 8, name: "Button Ghee Podi Idli (10)", category: "Idly's", price: 50 },

  // VADA'S
  { id: 9, name: "Vada (2)", category: "Vada's", price: 30 },
  { id: 10, name: "Sambar Vada (2)", category: "Vada's", price: 40 },
  { id: 11, name: "Perugu Vada (2)", category: "Vada's", price: 50 },

  // PURI
  { id: 12, name: "Puri (2)", category: "Puri", price: 50 },

  // UTTAPAM'S
  { id: 13, name: "Plain Uttapam (1)", category: "Uttapam's", price: 40 },
  { id: 14, name: "Onion Uttapam (1)", category: "Uttapam's", price: 50 },
  { id: 15, name: "Ghee Podi Uttapam (1)", category: "Uttapam's", price: 60 },

  // UPMA
  { id: 16, name: "Upma", category: "Upma", price: 30 },
  { id: 17, name: "Ghee Upma", category: "Upma", price: 40 },
  { id: 18, name: "Ghee Podi Upma", category: "Upma", price: 50 },

  // DOSA'S (REGULAR)
  { id: 19, name: "Plain Dosa", category: "Dosa's", price: 50 },
  { id: 20, name: "Onion Dosa", category: "Dosa's", price: 60 },
  { id: 21, name: "Upma Dosa", category: "Dosa's", price: 60 },
  { id: 22, name: "Masala Dosa", category: "Dosa's", price: 60 },
  { id: 23, name: "Chitti Pesara Dosa (3)", category: "Dosa's", price: 70 },
  { id: 24, name: "Pesara Plain Dosa", category: "Dosa's", price: 50 },
  { id: 25, name: "Pesara Onion Dosa", category: "Dosa's", price: 60 },
  { id: 26, name: "Pesara Masala Dosa", category: "Dosa's", price: 60 },
  { id: 27, name: "Pesara Upma Dosa", category: "Dosa's", price: 60 },

  // RAVA DOSA'S
  { id: 28, name: "Rava Dosa", category: "Rava Dosa's", price: 50 },
  { id: 29, name: "Rava Onion Dosa", category: "Rava Dosa's", price: 60 },
  { id: 30, name: "Rava Upma Dosa", category: "Rava Dosa's", price: 60 },
  { id: 31, name: "Rava Masala Dosa", category: "Rava Dosa's", price: 60 },
  { id: 32, name: "Rava Ghee Podi Dosa", category: "Rava Dosa's", price: 60 },
  { id: 33, name: "Rava Butter Masala Dosa", category: "Rava Dosa's", price: 70 },
  { id: 34, name: "Rava Butter Paneer Masala Dosa", category: "Rava Dosa's", price: 80 },

  // GHEE DOSA'S
  { id: 35, name: "Ghee Chitti Minapa Dosa (3)", category: "Ghee Dosa's", price: 70 },
  { id: 36, name: "Ghee Onion Dosa", category: "Ghee Dosa's", price: 70 },
  { id: 37, name: "Ghee Upma Dosa", category: "Ghee Dosa's", price: 70 },
  { id: 38, name: "Ghee Podi Dosa", category: "Ghee Dosa's", price: 70 },
  { id: 39, name: "Ghee Masala Dosa", category: "Ghee Dosa's", price: 70 },
  { id: 40, name: "Ghee Chitti Pesara Dosa", category: "Ghee Dosa's", price: 70 },
  { id: 41, name: "Ghee Pesara Plain Dosa", category: "Ghee Dosa's", price: 60 },
  { id: 42, name: "Ghee Pesara Onion Dosa", category: "Ghee Dosa's", price: 70 },
  { id: 43, name: "Ghee Pesara Masala Dosa", category: "Ghee Dosa's", price: 70 },
  { id: 44, name: "Ghee Pesara Upma Dosa", category: "Ghee Dosa's", price: 70 },

  // NELLORE KARAM DOSA'S
  { id: 45, name: "Nellore Karam Ghee Dosa", category: "Nellore Karam Dosa's", price: 70 },
  { id: 46, name: "Nellore Karam Ghee Podi Dosa", category: "Nellore Karam Dosa's", price: 70 },
  { id: 47, name: "Nellore Karam Ghee Upma Dosa", category: "Nellore Karam Dosa's", price: 70 },
  { id: 48, name: "Nellore Karam Onion Dosa", category: "Nellore Karam Dosa's", price: 70 },
  { id: 49, name: "Nellore Karam Masala Dosa", category: "Nellore Karam Dosa's", price: 70 },

  // BUTTER DOSA'S
  { id: 50, name: "Butter Dosa", category: "Butter Dosa's", price: 60 },
  { id: 51, name: "Butter Masala Dosa", category: "Butter Dosa's", price: 70 },
  { id: 52, name: "Butter Onion Dosa", category: "Butter Dosa's", price: 60 },
  { id: 53, name: "Butter Upma Dosa", category: "Butter Dosa's", price: 60 },
  { id: 54, name: "Butter Nellore Karam Dosa", category: "Butter Dosa's", price: 60 },
  { id: 55, name: "Butter Nellore Karam Masala Dosa", category: "Butter Dosa's", price: 70 },
  { id: 56, name: "Butter Nellore Karam Paneer Dosa", category: "Butter Dosa's", price: 80 },
  { id: 57, name: "Butter Ghee Podi Dosa", category: "Butter Dosa's", price: 60 },

  // PANEER DOSA'S
  { id: 58, name: "Paneer Dosa", category: "Paneer Dosa's", price: 80 },
  { id: 59, name: "Paneer Onion Dosa", category: "Paneer Dosa's", price: 90 },
  { id: 60, name: "Paneer Nellore Karam Dosa", category: "Paneer Dosa's", price: 90 },
  { id: 61, name: "Paneer Butter Dosa", category: "Paneer Dosa's", price: 80 },
  { id: 62, name: "Kaju Paneer Dosa", category: "Paneer Dosa's", price: 100 },
  { id: 63, name: "Kaju Butter Paneer Dosa", category: "Paneer Dosa's", price: 110 },

  // SPECIAL DOSA'S
  { id: 64, name: "Gayatri Vilas Special Dosa", category: "Special Dosa's", price: 80 },
  { id: 65, name: "MLA Dosa", category: "Special Dosa's", price: 80 },
  { id: 66, name: "70MM Dosa", category: "Special Dosa's", price: 80 },
  { id: 67, name: "Rameswaram Special Dosa (1)", category: "Special Dosa's", price: 50 },
  { id: 68, name: "Spong Dosa (2)", category: "Special Dosa's", price: 50 },
  { id: 69, name: "Ghee Podi Spong Dosa (2)", category: "Special Dosa's", price: 70 },

  // INDIAN BREADS
  { id: 70, name: "Chapati (1)", category: "Indian Breads", price: 50 },
  { id: 71, name: "Ghee Chapati (1)", category: "Indian Breads", price: 70 },
  { id: 72, name: "Pulka (3)", category: "Indian Breads", price: 50 },
  { id: 73, name: "Butter Pulka (3)", category: "Indian Breads", price: 70 },
  { id: 74, name: "Ghee Pulka (3)", category: "Indian Breads", price: 70 },
  { id: 75, name: "Parota (2)", category: "Indian Breads", price: 50 },

  // MEALS
  { id: 76, name: "Meals", category: "Meals", price: 130 },
  { id: 77, name: "Meals Parcel", category: "Meals", price: 140 },
  { id: 78, name: "Mini Meals", category: "Meals", price: 90 },
  { id: 79, name: "Mini Meals Parcel", category: "Meals", price: 100 },
  { id: 80, name: "Sambar Rice", category: "Meals", price: 80 },
  { id: 81, name: "Veg Biryani", category: "Meals", price: 80 },
  { id: 82, name: "Curd Rice", category: "Meals", price: 80 },
  { id: 83, name: "Special Meals - ₹200", category: "Meals", price: 200 },
  { id: 84, name: "Special Meals - ₹250", category: "Meals", price: 250 }
];

export const categories = [
  "All",
  "Idly's",
  "Vada's",
  "Puri",
  "Uttapam's",
  "Upma",
  "Dosa's",
  "Rava Dosa's",
  "Ghee Dosa's",
  "Nellore Karam Dosa's",
  "Butter Dosa's",
  "Paneer Dosa's",
  "Special Dosa's",
  "Indian Breads",
  "Meals"
];
