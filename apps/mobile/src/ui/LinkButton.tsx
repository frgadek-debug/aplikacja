import { Press } from './Pressable';
import { Text } from './Text';

export function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Press accessibilityRole="link" onPress={onPress} hitSlop={8} style={{ paddingVertical: 10 }}>
      <Text variant="label" tone="cobalt" style={{ fontSize: 15 }}>
        {label}
      </Text>
    </Press>
  );
}
