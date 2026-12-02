import api from '../api/api';

export const avatarSource = (avatarUrl?: string) => {
  if (!avatarUrl) return '';
  // Stored avatar paths already include the API prefix.
  return api.getUri({ url: avatarUrl.replace(/^\/api(?=\/)/, '') });
};
