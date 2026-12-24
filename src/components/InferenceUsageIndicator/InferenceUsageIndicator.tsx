import React, {useState} from 'react';
import {Pressable, Text, View} from 'react-native';

import {observer} from 'mobx-react-lite';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {useTheme} from '../../hooks';
import {chatSessionStore, modelStore} from '../../store';

import {createStyles} from './styles';

const formatCount = (value: number | undefined): string =>
  value === undefined || !Number.isFinite(value)
    ? '—'
    : Math.max(0, Math.round(value)).toLocaleString();

export const InferenceUsageIndicator: React.FC<{
  onIncreaseContext?: () => void;
}> = observer(({onIncreaseContext}) => {
  const [expanded, setExpanded] = useState(false);
  const theme = useTheme();
  const styles = createStyles(theme);
  const snapshot = chatSessionStore.lastCompletionResult;
  const isGenerating = chatSessionStore.isGenerating;
  const liveOutput = chatSessionStore.liveOutputTokenCount;

  const contextLimit =
    modelStore.activeContextSettings?.n_ctx ??
    modelStore.activeModelCaps.effectiveContextLength ??
    modelStore.activeModel?.ggufMetadata?.context_length;
  const promptTokens = snapshot?.used;
  const completedOutput = snapshot?.tokensPredicted;
  const outputTokens = isGenerating ? liveOutput : completedOutput;
  const lastTurnContext =
    promptTokens === undefined || completedOutput === undefined
      ? undefined
      : promptTokens + completedOutput;
  const percentage =
    lastTurnContext !== undefined &&
    contextLimit !== undefined &&
    Number.isFinite(contextLimit) &&
    contextLimit > 0
      ? Math.min(100, (lastTurnContext / contextLimit) * 100)
      : undefined;

  if (!modelStore.activeModel && !snapshot) {
    return null;
  }

  const summary = isGenerating
    ? 'Live · ~' + formatCount(liveOutput) + ' output chunks'
    : lastTurnContext !== undefined &&
        contextLimit !== undefined &&
        contextLimit > 0
      ? 'Last turn · ' +
        formatCount(lastTurnContext) +
        ' / ' +
        formatCount(contextLimit)
      : 'Usage · ' + formatCount(contextLimit) + ' context';

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{expanded}}
        accessibilityLabel="Token and context usage"
        onPress={() => setExpanded(value => !value)}
        style={styles.trigger}
        testID="inference-usage-toggle">
        <Icon
          name="chart-box-outline"
          size={14}
          color={theme.colors.onSurfaceVariant}
        />
        <Text numberOfLines={1} style={styles.triggerText}>
          {summary}
        </Text>
        <Icon
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={14}
          color={theme.colors.onSurfaceVariant}
        />
      </Pressable>

      {expanded && (
        <View style={styles.panel} testID="inference-usage-panel">
          <View style={styles.row}>
            <Text style={styles.label}>Configured context window</Text>
            <Text style={styles.value}>{formatCount(contextLimit)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Last prompt processed</Text>
            <Text style={styles.value}>{formatCount(promptTokens)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isGenerating
                ? 'Output chunks this run (live)'
                : 'Last output tokens'}
            </Text>
            <Text style={styles.value}>{formatCount(outputTokens)}</Text>
          </View>
          {lastTurnContext !== undefined && (
            <>
              <View style={styles.row}>
                <Text style={styles.label}>Last turn context usage</Text>
                <Text style={styles.value}>
                  {formatCount(lastTurnContext)} / {formatCount(contextLimit)}
                  {percentage !== undefined
                    ? ' · ' + percentage.toFixed(1) + '%'
                    : ''}
                </Text>
              </View>
              {percentage !== undefined && (
                <View
                  accessibilityLabel="Last turn context usage"
                  accessibilityValue={{min: 0, max: 100, now: percentage}}
                  style={styles.meterTrack}>
                  <View
                    style={[
                      styles.meterFill,
                      {width: String(percentage) + '%'},
                    ]}
                  />
                </View>
              )}
            </>
          )}
          {onIncreaseContext && (
            <Pressable
              accessibilityRole="button"
              onPress={onIncreaseContext}
              style={styles.contextAction}
              testID="usage-increase-context">
              <Text style={styles.contextActionText}>
                Increase context window
              </Text>
            </Pressable>
          )}
          <Text style={styles.footnote}>
            Live count is streamed output chunks, not an exact tokenizer count.
            Completed counts come from the model runtime.
          </Text>
        </View>
      )}
    </View>
  );
});
