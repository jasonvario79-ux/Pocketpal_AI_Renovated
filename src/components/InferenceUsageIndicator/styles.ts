import {StyleSheet} from 'react-native';

import {Theme} from '../../utils/types';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 12,
      paddingBottom: 4,
      backgroundColor: theme.colors.background,
    },
    trigger: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: theme.colors.surfaceVariant,
    },
    triggerText: {
      fontSize: 11,
      color: theme.colors.onSurfaceVariant,
      flexShrink: 1,
      fontVariant: ['tabular-nums'],
    },
    panel: {
      marginTop: 5,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.outline,
      backgroundColor: theme.colors.surface,
      gap: 5,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    label: {
      flexShrink: 1,
      fontSize: 11,
      color: theme.colors.onSurfaceVariant,
    },
    value: {
      fontSize: 11,
      color: theme.colors.onSurface,
      fontVariant: ['tabular-nums'],
      fontWeight: '600',
    },
    meterTrack: {
      height: 5,
      marginTop: 2,
      borderRadius: 3,
      overflow: 'hidden',
      backgroundColor: theme.colors.surfaceDisabled,
    },
    meterFill: {
      height: 5,
      borderRadius: 3,
      backgroundColor: theme.colors.primary,
    },
    contextAction: {
      alignSelf: 'flex-start',
      paddingVertical: 3,
    },
    contextActionText: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    footnote: {
      fontSize: 10,
      color: theme.colors.onSurfaceVariant,
    },
  });
