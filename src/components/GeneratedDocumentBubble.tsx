import React, {useState} from 'react';
import {Alert, View} from 'react-native';
import {Button, Card, Text} from 'react-native-paper';
import Share from 'react-native-share';
import * as RNFS from '@dr.pogodin/react-native-fs';

import type {DocumentFormat} from '../services/pythonDocumentGenerator';

interface GeneratedDocumentBubbleProps {
  title: string;
  fileName: string;
  filePath: string;
  format: DocumentFormat;
  mimeType: string;
  sizeBytes: number;
}

const formatSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const GeneratedDocumentBubble: React.FC<
  GeneratedDocumentBubbleProps
> = ({title, fileName, filePath, format, mimeType, sizeBytes}) => {
  const [sharing, setSharing] = useState(false);

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const exists = await RNFS.exists(filePath);
      if (!exists) {
        throw new Error('This generated file is no longer available. Please create it again.');
      }
      await Share.open({
        url: filePath.startsWith('file://') ? filePath : `file://${filePath}`,
        title: fileName,
        type: mimeType,
        failOnCancel: false,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/user did not share|cancel/i.test(message)) {
        Alert.alert('Unable to share document', message);
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <Card mode="outlined" style={{marginVertical: 8}} testID="generated-document-bubble">
      <Card.Content>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
          <Text variant="headlineMedium">📄</Text>
          <View style={{flex: 1}}>
            <Text variant="titleMedium">{title}</Text>
            <Text variant="bodySmall" numberOfLines={1}>{fileName}</Text>
            <Text variant="labelSmall">
              {format.toUpperCase()}
              {sizeBytes > 0 ? ` · ${formatSize(sizeBytes)}` : ''}
            </Text>
          </View>
        </View>
        <Button
          mode="contained"
          icon="share-variant"
          onPress={handleShare}
          loading={sharing}
          disabled={sharing}
          style={{marginTop: 12}}
          testID="generated-document-share">
          Share document
        </Button>
      </Card.Content>
    </Card>
  );
};
