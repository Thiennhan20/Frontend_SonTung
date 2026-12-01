import QRCode from 'qrcode';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

interface QrBadgeProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
}

export function QrBadge({
  value,
  size = 180,
  fgColor = '#0A2B4F',
  bgColor = '#FFFFFF',
}: QrBadgeProps) {
  const { pathData, totalCells } = useMemo(() => {
    const qr = QRCode.create(value || 'EMPTY', { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const quiet = 2;
    let d = '';
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.modules.get(r, c)) {
          const x = c + quiet;
          const y = r + quiet;
          d += `M${x} ${y}h1v1h-1z`;
        }
      }
    }
    return { pathData: d, totalCells: count + quiet * 2 };
  }, [value]);

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: bgColor,
          padding: 12,
          borderRadius: 16,
          borderCurve: 'continuous',
        },
      ]}>
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${totalCells} ${totalCells}`}
        accessibilityLabel={`Mã QR ${value}`}>
        <Rect x={0} y={0} width={totalCells} height={totalCells} fill={bgColor} />
        <Path d={pathData} fill={fgColor} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
});

