import { Alert } from 'react-native';

export function confirm(title: string, message: string, action: string, onConfirm: () => void) {
  Alert.alert(title, message, [{ text: 'Cancelar', style: 'cancel' }, { text: action, onPress: onConfirm }]);
}
