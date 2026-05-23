import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ElementRef,
} from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { APP_NAME } from '../constants/app';

type CaptureMode = 'photo' | 'video';

type Props = {
  visible: boolean;
  accentColor: string;
  onClose: () => void;
  onCaptured: (uri: string, mediaType: 'image' | 'video') => void;
  onPermissionFlowStart?: () => void;
  onPermissionFlowEnd?: () => void;
};

function formatRecordingTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const VaultCameraModal = ({
  visible,
  accentColor,
  onClose,
  onCaptured,
  onPermissionFlowStart,
  onPermissionFlowEnd,
}: Props) => {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<ElementRef<typeof CameraView>>(null);
  const recordingPromiseRef = useRef<Promise<{ uri: string } | undefined> | null>(null);
  const isMountedRef = useRef(true);
  const recordingStartedAtRef = useRef<number | null>(null);

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();
  const [mode, setMode] = useState<CaptureMode>('photo');
  const [cameraReady, setCameraReady] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const resetState = useCallback(() => {
    setMode('photo');
    setCameraReady(false);
    setPhotoBusy(false);
    setRecording(false);
    setStopping(false);
    setRecordingSeconds(0);
    recordingPromiseRef.current = null;
    recordingStartedAtRef.current = null;
  }, []);

  const stopActiveRecording = useCallback(() => {
    const camera = cameraRef.current;
    if (camera) {
      try {
        camera.stopRecording();
      } catch {
        // ignore — may already be stopped
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopActiveRecording();
      recordingPromiseRef.current = null;
    };
  }, [stopActiveRecording]);

  useEffect(() => {
    if (!visible) {
      stopActiveRecording();
      resetState();
    }
  }, [visible, resetState, stopActiveRecording]);

  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      return;
    }
    recordingStartedAtRef.current = Date.now();
    const tick = () => {
      const started = recordingStartedAtRef.current;
      if (started != null) {
        setRecordingSeconds(Math.floor((Date.now() - started) / 1000));
      }
    };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [recording]);

  const handleClose = () => {
    if (recording) {
      stopActiveRecording();
    }
    resetState();
    onClose();
  };

  const ensurePermissions = async (): Promise<boolean> => {
    onPermissionFlowStart?.();
    try {
      if (!cameraPermission?.granted) {
        const cam = await requestCameraPermission();
        if (!cam.granted) {
          return false;
        }
      }
      if (mode === 'video' && !micPermission?.granted) {
        const mic = await requestMicPermission();
        if (!mic.granted) {
          return false;
        }
      }
      return true;
    } finally {
      onPermissionFlowEnd?.();
    }
  };

  const requestCameraAccess = async () => {
    onPermissionFlowStart?.();
    try {
      await requestCameraPermission();
    } finally {
      onPermissionFlowEnd?.();
    }
  };

  const finishVideoCapture = async (uri: string) => {
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // ignore
    }
    onCaptured(uri, 'video');
    resetState();
    onClose();
  };

  const startRecording = async () => {
    const camera = cameraRef.current;
    if (!camera || !cameraReady || recording || photoBusy || stopping) {
      return;
    }
    const ok = await ensurePermissions();
    if (!ok) {
      return;
    }

    setRecording(true);
    setStopping(false);

    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {
      // ignore
    }

    const promise = camera.recordAsync({ maxDuration: 120 });
    recordingPromiseRef.current = promise;

    try {
      const video = await promise;
      if (!isMountedRef.current) {
        return;
      }
      if (video?.uri) {
        await finishVideoCapture(video.uri);
      }
    } catch {
      // User stopped or recording failed
    } finally {
      if (isMountedRef.current) {
        setRecording(false);
        setStopping(false);
        recordingPromiseRef.current = null;
        recordingStartedAtRef.current = null;
      }
    }
  };

  const handleStopRecording = () => {
    if (!recording || stopping) {
      return;
    }
    setStopping(true);
    stopActiveRecording();
    // recordAsync promise resolves after stopRecording(); finally block clears state
  };

  const takePhoto = async () => {
    const camera = cameraRef.current;
    if (!camera || !cameraReady || photoBusy || recording) {
      return;
    }
    const ok = await ensurePermissions();
    if (!ok) {
      return;
    }
    setPhotoBusy(true);
    try {
      const photo = await camera.takePictureAsync({ quality: 0.92 });
      if (photo?.uri && isMountedRef.current) {
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {
          // ignore
        }
        onCaptured(photo.uri, 'image');
        resetState();
        onClose();
      }
    } catch {
      // ignore
    } finally {
      if (isMountedRef.current) {
        setPhotoBusy(false);
      }
    }
  };

  const onShutterPress = () => {
    if (mode === 'photo') {
      void takePhoto();
    } else if (!recording) {
      void startRecording();
    }
  };

  const switchMode = (next: CaptureMode) => {
    if (recording || photoBusy) {
      return;
    }
    setMode(next);
  };

  if (!visible) {
    return null;
  }

  const permissionPending = cameraPermission == null;
  const permissionDenied = cameraPermission != null && !cameraPermission.granted;
  const controlsLocked = photoBusy || stopping;

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={handleClose}>
      <View style={styles.root}>
        {permissionPending ? (
          <View style={styles.centered}>
            <ActivityIndicator color={accentColor} size="large" />
          </View>
        ) : permissionDenied ? (
          <View style={[styles.centered, { paddingHorizontal: 32 }]}>
            <Text style={styles.permissionTitle}>Camera access needed</Text>
            <Text style={styles.permissionBody}>
              {APP_NAME} saves photos and videos directly to your vault — never to the Camera Roll.
            </Text>
            <Pressable
              onPress={() => void requestCameraAccess()}
              style={[styles.permissionBtn, { backgroundColor: accentColor }]}
            >
              <Text style={styles.permissionBtnText}>Allow Camera</Text>
            </Pressable>
            <Pressable onPress={handleClose} style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing="back"
              mode={mode === 'video' ? 'video' : 'picture'}
              videoQuality="1080p"
              onCameraReady={() => setCameraReady(true)}
            />

            <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
              <Pressable
                onPress={handleClose}
                style={styles.topBtn}
                hitSlop={12}
                disabled={stopping}
              >
                <Text style={styles.topBtnText}>✕</Text>
              </Pressable>
              <Text style={styles.topTitle}>Take Photo / Video</Text>
              <View style={styles.topBtnSpacer} />
            </View>

            {recording ? (
              <View style={[styles.recordingBanner, { top: insets.top + 52 }]}>
                <View style={styles.recordingLeft}>
                  <View style={styles.recDot} />
                  <Text style={styles.recLabel}>REC</Text>
                  <Text style={styles.recTimer}>{formatRecordingTime(recordingSeconds)}</Text>
                </View>
              </View>
            ) : (
              <View style={[styles.modeRow, { top: insets.top + 56 }]}>
                <Pressable
                  onPress={() => switchMode('photo')}
                  disabled={controlsLocked}
                  style={[
                    styles.modePill,
                    mode === 'photo' && { backgroundColor: accentColor },
                    controlsLocked && styles.modePillDisabled,
                  ]}
                >
                  <Text style={[styles.modeText, mode === 'photo' && styles.modeTextActive]}>
                    Photo
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => switchMode('video')}
                  disabled={controlsLocked}
                  style={[
                    styles.modePill,
                    mode === 'video' && { backgroundColor: accentColor },
                    controlsLocked && styles.modePillDisabled,
                  ]}
                >
                  <Text style={[styles.modeText, mode === 'video' && styles.modeTextActive]}>
                    Video
                  </Text>
                </Pressable>
              </View>
            )}

            <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 24) }]}>
              {recording ? (
                <>
                  <Text style={styles.hint}>Recording — saved to vault when you stop</Text>
                  <Pressable
                    onPress={handleStopRecording}
                    disabled={stopping}
                    style={({ pressed }) => [
                      styles.stopBtn,
                      stopping && styles.stopBtnDisabled,
                      pressed && !stopping && { opacity: 0.9 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Stop recording"
                  >
                    {stopping ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.stopBtnText}>Stop</Text>
                    )}
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={styles.hint}>
                    {mode === 'photo'
                      ? 'Saved privately to vault'
                      : 'Tap the button to start recording'}
                  </Text>
                  <Pressable
                    onPress={onShutterPress}
                    disabled={!cameraReady || controlsLocked}
                    style={({ pressed }) => [
                      styles.shutterOuter,
                      pressed && { opacity: 0.9 },
                      (!cameraReady || controlsLocked) && { opacity: 0.5 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={mode === 'photo' ? 'Take photo' : 'Start recording'}
                  >
                    {photoBusy ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <View
                        style={[
                          styles.shutterInner,
                          mode === 'video' && styles.shutterVideo,
                          mode === 'photo' && { borderColor: accentColor },
                        ]}
                      />
                    )}
                  </Pressable>
                </>
              )}
            </View>
          </>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    ...StyleSheet.absoluteFillObject,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  permissionTitle: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
  },
  permissionBody: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 28,
  },
  permissionBtn: {
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 12,
  },
  permissionBtnText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  cancelLink: {
    marginTop: 20,
    padding: 12,
  },
  cancelLinkText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 16,
    fontWeight: '600',
  },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    zIndex: 10,
  },
  topBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBtnSpacer: {
    width: 44,
  },
  topBtnText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
  },
  topTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
  },
  recordingBanner: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
    zIndex: 10,
  },
  recordingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  recDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ff453a',
  },
  recLabel: {
    color: '#ff453a',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
  recTimer: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    minWidth: 52,
  },
  modeRow: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 999,
    padding: 4,
    zIndex: 10,
  },
  modePill: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 999,
  },
  modePillDisabled: {
    opacity: 0.5,
  },
  modeText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 15,
    fontWeight: '600',
  },
  modeTextActive: {
    color: '#fff',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    zIndex: 10,
    paddingHorizontal: 24,
  },
  hint: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 20,
    textAlign: 'center',
  },
  shutterOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
    borderWidth: 4,
  },
  shutterVideo: {
    borderRadius: 12,
    backgroundColor: '#ff453a',
    borderWidth: 0,
    width: 56,
    height: 56,
  },
  stopBtn: {
    width: '100%',
    maxWidth: 280,
    minHeight: 64,
    borderRadius: 16,
    backgroundColor: '#ff453a',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ff453a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  stopBtnDisabled: {
    opacity: 0.7,
  },
  stopBtnText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});

export default VaultCameraModal;
