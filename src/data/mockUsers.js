export const mockUsers = [
  {
    id: 'admin-001',
    name: 'Abebe Girma',
    phone: '+251911000001',
    role: 'admin',
    email: 'abebe.girma@kinetistep.com',
    avatar: null,
    joinDate: '2024-01-10',
    lastLogin: new Date().toISOString(),
    permissions: ['all'],
  },
  {
    id: 'admin-002',
    name: 'Sara Tesfaye',
    phone: '+251911000002',
    role: 'admin',
    email: 'sara.tesfaye@kinetistep.com',
    avatar: null,
    joinDate: '2024-01-15',
    lastLogin: new Date(Date.now() - 86400000).toISOString(),
    permissions: ['all'],
  },
];

export const findUserByPhone = (phone) =>
  mockUsers.find((u) => u.phone === phone);
