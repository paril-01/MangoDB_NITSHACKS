import React from 'react';
import { Image, View } from 'react-native';

export default function HeaderImage() {
  // At runtime, Metro needs static require. For now, show a spacer.
  // If you copy an image into app/assets and rename to header.jpg, uncomment below.
  // return <Image source={require('../assets/header.jpg')} style={{ width: '100%', height: 160, resizeMode: 'cover', borderRadius: 8 }} />;
  return <View style={{ height: 12 }} />;
}
