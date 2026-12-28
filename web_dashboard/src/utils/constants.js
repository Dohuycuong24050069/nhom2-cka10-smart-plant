// src/utils/constants.js
export const PLANT_TYPES = {
  chili: {
    key: 'chili',
    name: 'Cây ớt',
    shortName: 'Ớt',
    pumpId: 2,
    pumpName: 'Bơm 2 (Thuốc sinh học)',
  },
};

export const DISEASE_LABELS = {
  // 5 lớp của mô hình YOLOv11n best (4).pt
  'Red Chili': {
    key: 'Red Chili',
    name: 'Quả ớt chín đỏ (Khỏe)',
    plant: 'chili',
    category: 'Khỏe mạnh',
    color: '#22c55e',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
  },
  'Green Chilli': {
    key: 'Green Chilli',
    name: 'Quả ớt xanh (Khỏe)',
    plant: 'chili',
    category: 'Khỏe mạnh',
    color: '#22c55e',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
  },
  lacayotkhoe: {
    key: 'lacayotkhoe',
    name: 'Lá cây ớt khỏe',
    plant: 'chili',
    category: 'Khỏe mạnh',
    color: '#22c55e',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
  },
  ladybug: {
    key: 'ladybug',
    name: 'Côn trùng / Sâu bọ (ladybug)',
    plant: 'chili',
    category: 'Sâu bọ',
    color: '#eab308',
    badgeClass: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
  },
  laotbenh: {
    key: 'laotbenh',
    name: 'Lá ớt bị bệnh',
    plant: 'chili',
    category: 'Bệnh hại',
    color: '#ef4444',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  },
  bo_tri: {
    key: 'bo_tri',
    name: 'Bọ trĩ',
    plant: 'chili',
    category: 'Sâu bọ',
    color: '#eab308',
    badgeClass: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
  },
  rep_muoi: {
    key: 'rep_muoi',
    name: 'Rệp muội',
    plant: 'chili',
    category: 'Sâu bọ',
    color: '#f97316',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  },
  bo_phan_trang: {
    key: 'bo_phan_trang',
    name: 'Bọ phấn trắng',
    plant: 'chili',
    category: 'Sâu bọ',
    color: '#06b6d4',
    badgeClass: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  },
  sau_khoang: {
    key: 'sau_khoang',
    name: 'Sâu khoang',
    plant: 'chili',
    category: 'Sâu bọ',
    color: '#a855f7',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  },
  than_thu: {
    key: 'than_thu',
    name: 'Bệnh thán thư',
    plant: 'chili',
    category: 'Bệnh hại',
    color: '#ef4444',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  },
  dom_la_vi_khuan: {
    key: 'dom_la_vi_khuan',
    name: 'Đốm lá vi khuẩn',
    plant: 'chili',
    category: 'Bệnh hại',
    color: '#ec4899',
    badgeClass: 'bg-pink-100 text-pink-800 dark:bg-pink-900/40 dark:text-pink-300',
  },
};

export const PUMP_INFO = {
  1: { id: 1, name: 'Bơm 1', desc: 'Tưới nước sạch (Cây ớt)', color: 'sky', flowRateMlPerSec: 12 },
  2: { id: 2, name: 'Bơm 2', desc: 'Phun thuốc sinh học (Cây ớt)', color: 'emerald', flowRateMlPerSec: 8 },
};

export const ROLES = {
  admin: { label: 'Quản trị viên', canView: true, canControl: true, canManageUsers: true, canEditSettings: true },
  operator: { label: 'Người vận hành', canView: true, canControl: true, canManageUsers: false, canEditSettings: false },
  viewer: { label: 'Người xem', canView: true, canControl: false, canManageUsers: false, canEditSettings: false },
};
