FROM timescale/timescaledb:2.32.3-pg17 AS strip

# Keep only the pinned TimescaleDB version and drop LLVM (JIT is off): ~1.9 GB -> ~0.3 GB.
# Upgrading TimescaleDB: bump both tags, rebuild, then run ALTER EXTENSION timescaledb UPDATE.
RUN cd /usr/local/lib/postgresql \
  && find . -maxdepth 1 -name 'timescaledb*-2.*.so' ! -name '*-2.32.3.so' -delete \
  && rm -rf bitcode llvmjit.so llvmjit_types.bc /usr/lib/libLLVM* \
  && cd /usr/local/share/postgresql/extension \
  && find . -name 'timescaledb--*.sql' ! -name '*--2.32.3.sql' -delete

FROM scratch
COPY --from=strip / /

ENV PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
  LANG=en_US.utf8 \
  PG_MAJOR=17 \
  PGDATA=/var/lib/postgresql/data
VOLUME /var/lib/postgresql/data
EXPOSE 5432
STOPSIGNAL SIGINT
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["postgres"]
