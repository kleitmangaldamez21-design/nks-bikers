import { createContext, useContext } from 'react';

export const UserIdContext = createContext('');
export const useUserId = () => useContext(UserIdContext);
