#!/bin/bash

# Create dist directory if it doesn't exist
mkdir -p dist

# Copy all files from dist/public to dist root
cp -R dist/public/* dist/

# Ensure index.html exists and is accessible
if [ -f dist/index.html ]; then
  echo "Successfully prepared files for deployment"
  echo "index.html is present in dist directory"
else
  echo "Error: index.html not found in dist directory"
  exit 1
fi