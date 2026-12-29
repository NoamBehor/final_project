import { GroupedTranscription, TranscriptionItem } from '../types/transcription';

export function groupTranscriptions(items: TranscriptionItem[]): GroupedTranscription[] {
  const groupsMap = new Map<
    string,
    {
      groupKey: string;
      frequency: string;
      embeddingDim: number;
      createdAt: string;
      segments: TranscriptionItem[];
    }
  >();

  for (const item of items) {
    const groupKey =
      item.streamId ||
      item.stream_id ||
      `${item.frequency}-${new Date(item.createdAt).toISOString().slice(0, 13)}`;

    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, {
        groupKey,
        frequency: item.frequency,
        embeddingDim: item.embeddingDim,
        createdAt: item.createdAt,
        segments: [],
      });
    }

    const group = groupsMap.get(groupKey)!;
    group.segments.push(item);

    if (new Date(item.createdAt) > new Date(group.createdAt)) {
      group.createdAt = item.createdAt;
    }
  }

  return Array.from(groupsMap.values())
    .map((group) => {
      const sorted = [...group.segments].sort((a, b) => {
        const seqA = a.sequenceNumber ?? a.sequence_number ?? null;
        const seqB = b.sequenceNumber ?? b.sequence_number ?? null;
        if (seqA !== null && seqB !== null && seqA !== seqB) {
          return seqA - seqB;
        }
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });

      return {
        groupKey: group.groupKey,
        frequency: group.frequency,
        embeddingDim: group.embeddingDim,
        createdAt: group.createdAt,
        messageIds: sorted.map((s) => s.messageId),
        segmentCount: sorted.length,
        originalText: sorted.map((s) => (s.originalText || '').trim()).filter(Boolean).join(' '),
        correctedText: sorted.map((s) => (s.correctedText || '').trim()).filter(Boolean).join(' '),
        reviewSnippets: sorted.flatMap((s) => s.reviewSnippets || []),
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}