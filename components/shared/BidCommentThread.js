// components/shared/BidCommentThread.js
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addBidComment,
  getBidComments,
  listenBidComments,
} from "../../services/bids/comments";
import ProfileAvatar from "./requests/ProfileAvatar";

const PRIMARY = "#0a84ff";
const TEXT = "#0f1f2a";
const MUTED = "#6B7280";
const BORDER = "#e6eef4";
const SUBTLE = "#F9FAFB";

const MONTHS = [
  "jan","feb","mar","apr","maj","jun",
  "jul","aug","sep","okt","nov","dec",
];

function formatCommentTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  const isToday = date.toDateString() === new Date().toDateString();
  if (isToday) return `kl. ${h}:${m}`;
  return `${date.getDate()}. ${MONTHS[date.getMonth()]} kl. ${h}:${m}`;
}

const MAX_VISIBLE = 3;

export default function BidCommentThread({
  bidId,
  requestId,
  bidMessage,
  providerName,
  providerAvatar,
  isOwner,
  isAccepted,
}) {
  const queryClient = useQueryClient();
  const [inputText, setInputText] = useState("");
  const [showAll, setShowAll] = useState(false);
  const myRole = isOwner ? "owner" : "mechanic";

  const { data: comments = [], isLoading } = useQuery({
    queryKey: ["bidComments", bidId],
    queryFn: () => getBidComments(bidId),
    staleTime: 0,
    enabled: !!bidId,
  });

  const mutation = useMutation({
    mutationFn: ({ msg }) => addBidComment(bidId, requestId, msg, myRole),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bidComments", bidId] });
      setInputText("");
    },
  });

  useEffect(() => {
    if (!bidId) return;
    return listenBidComments(bidId, () => {
      queryClient.invalidateQueries({ queryKey: ["bidComments", bidId] });
    });
  }, [bidId, queryClient]);

  const handleSend = () => {
    const text = inputText.trim();
    if (!text || mutation.isPending) return;
    mutation.mutate({ msg: text });
  };

  const visibleComments = showAll ? comments : comments.slice(0, MAX_VISIBLE);
  const hiddenCount = comments.length - MAX_VISIBLE;

  return (
    <View style={s.container}>
      {/* Original bid message as first entry in thread */}
      {!!bidMessage && (
        <View style={[s.commentRow, !isOwner && s.commentRowMine]}>
          {isOwner && (
            <ProfileAvatar
              value={providerAvatar}
              name={providerName}
              containerStyle={s.smallAvatar}
              textStyle={s.smallAvatarText}
            />
          )}
          <View style={[s.bubble, !isOwner ? s.bubbleMine : s.bubbleOther]}>
            <View style={s.bubbleMeta}>
              <Text style={[s.bubbleAuthor, !isOwner && s.bubbleAuthorMine]}>
                {!isOwner ? "Dig" : providerName}
              </Text>
            </View>
            <Text style={[s.bubbleText, !isOwner && s.bubbleTextMine]}>
              {bidMessage}
            </Text>
          </View>
        </View>
      )}

      {/* Comment list */}
      {isLoading ? (
        <ActivityIndicator size="small" color={PRIMARY} style={s.loader} />
      ) : (
        <>
          {visibleComments.map((c) => {
            const isMine = c.author_role === myRole;
            return (
              <View key={c.id} style={[s.commentRow, isMine && s.commentRowMine]}>
                {!isMine && (
                  <View style={s.commentInitial}>
                    <Text style={s.commentInitialText}>
                      {String(c.authorName || "?")[0].toUpperCase()}
                    </Text>
                  </View>
                )}
                <View
                  style={[
                    s.bubble,
                    isMine ? s.bubbleMine : s.bubbleOther,
                  ]}
                >
                  <View style={s.bubbleMeta}>
                    <Text style={[s.bubbleAuthor, isMine && s.bubbleAuthorMine]}>
                      {isMine ? "Dig" : c.authorName}
                    </Text>
                    <Text style={[s.bubbleTime, isMine && s.bubbleTimeMine]}>
                      {formatCommentTime(c.created_at)}
                    </Text>
                  </View>
                  <Text style={[s.bubbleText, isMine && s.bubbleTextMine]}>
                    {c.message}
                  </Text>
                </View>
              </View>
            );
          })}

          {!showAll && hiddenCount > 0 && (
            <TouchableOpacity
              onPress={() => setShowAll(true)}
              style={s.showAllBtn}
              activeOpacity={0.8}
            >
              <Text style={s.showAllText}>
                Se alle {comments.length} spørgsmål
              </Text>
            </TouchableOpacity>
          )}
        </>
      )}

      {/* Input — hidden when bid is accepted */}
      {!isAccepted && (
        <View style={s.inputRow}>
          <TextInput
            style={s.input}
            placeholder={
              isOwner
                ? "Skriv et spørgsmål til mekanikeren..."
                : "Skriv et svar til bådejeren..."
            }
            placeholderTextColor={MUTED}
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={500}
            returnKeyType="default"
          />
          <TouchableOpacity
            style={[
              s.sendBtn,
              (!inputText.trim() || mutation.isPending) && s.sendBtnDisabled,
            ]}
            onPress={handleSend}
            disabled={!inputText.trim() || mutation.isPending}
            activeOpacity={0.85}
          >
            {mutation.isPending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="arrow-up" size={16} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
      )}

      {mutation.isError && (
        <Text style={s.errorText}>
          {mutation.error?.message || "Kunne ikke sende beskeden."}
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    gap: 8,
    paddingTop: 4,
  },
  loader: {
    marginVertical: 8,
  },

  // Original bid avatar (owner view)
  smallAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    flexShrink: 0,
  },
  smallAvatarText: {
    fontSize: 11,
    fontWeight: "800",
  },

  // Comments
  commentRow: {
    flexDirection: "row",
    gap: 6,
    alignItems: "flex-end",
  },
  commentRowMine: {
    flexDirection: "row-reverse",
  },
  commentInitial: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  commentInitialText: {
    fontSize: 11,
    fontWeight: "800",
    color: MUTED,
  },
  bubble: {
    maxWidth: "78%",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  bubbleMine: {
    backgroundColor: PRIMARY,
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: "#F3F4F6",
    borderBottomLeftRadius: 4,
  },
  bubbleMeta: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  bubbleAuthor: {
    fontSize: 11,
    fontWeight: "800",
    color: MUTED,
  },
  bubbleAuthorMine: {
    color: "rgba(255,255,255,0.75)",
  },
  bubbleTime: {
    fontSize: 11,
    color: MUTED,
  },
  bubbleTimeMine: {
    color: "rgba(255,255,255,0.6)",
  },
  bubbleText: {
    fontSize: 13,
    color: TEXT,
    lineHeight: 18,
    fontWeight: "500",
  },
  bubbleTextMine: {
    color: "#fff",
  },

  // Show all
  showAllBtn: {
    alignSelf: "center",
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  showAllText: {
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY,
  },

  // Input
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 8 : 4,
    marginTop: 4,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: TEXT,
    maxHeight: 80,
    fontWeight: "500",
    paddingTop: 0,
    paddingBottom: 0,
  },
  sendBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },

  errorText: {
    fontSize: 12,
    color: "#DC2626",
    fontWeight: "600",
  },
});
